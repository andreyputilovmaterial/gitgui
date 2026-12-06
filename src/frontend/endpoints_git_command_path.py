


from urllib.parse import urlparse, parse_qs, unquote, quote # to detect path within endpoints
import json # for responding, obviously
from pathlib import Path # for resolving paths to resources
import re # to check url params against "1", "yes", "affirmative", etc...
import argparse
from io import BytesIO



from collections.abc import Callable, Iterable
from .common_functions import JSONEncoder





def sanitize_command(command,is_binary:bool=False,app_config:dict|None=None) -> list[str] | Callable:

    def startswith(seq, prefix):
        return seq[:len(prefix)] == prefix
    
    def sanitize_git_command(command,is_binary:bool=False,app_config:dict|None=None) -> list[str]:
        if not app_config:
            app_config = {}
        command = [*command]

        config_git_dir: str | Path | None = app_config.get("git_directory")
        config_working_tree: str | Path | None = app_config.get("working_tree")
        if config_git_dir is None: # to make linter happy
            raise ValueError(f'execute git command: config.git_directory is required')
        if config_working_tree is None: # to make linter happy
            raise ValueError(f'execute git command: config.working_tree is required')
        git_dir = Path(config_git_dir).resolve()
        working_tree = Path(config_working_tree).resolve()
        command = [] \
            + [ command[0] ] \
            + [
                '--git-dir'
                ,git_dir,
                '--work-tree',
                working_tree,
            ] \
            + [
                '--no-pager',
            ] \
            + ( [
                '-c',
                'i18n.logOutputEncoding=utf-8',
            ] if not is_binary else [] ) \
            + \
            [ *command[1:] ]
        return command

    def sanitize_test_command(command,is_binary:bool=False,app_config:dict|None=None) -> list[str]:
        if startswith(command,['test','python','~/test.py']):
            return ['python','-c',r'import time,random,sys;k=int(random.random()*13+9);print(f"Will do {k} iterations");[(d:=random.random()*4+2,n:="".join(str(int(random.random()*10)) for _ in range(5)),print(f"Hello #{c+1}, {n} ({k-c-1} left)!"),random.random()>.5 and print(f"Uuhhhh #{c+1}, {n}!",file=sys.stderr),time.sleep(d)) for c in range(k)]']
        else:
            raise Exception(f'cli: handle_command: unrecognized test command: {repr(command)}')
    
    def sanitize_catfile_command(command,is_binary:bool=False,app_config:dict|None=None) -> Callable:
        class CatfileUsageError(ValueError):
            pass
        class CatfileArgumentParser(argparse.ArgumentParser):
            def error(self, message):
                raise CatfileUsageError(message)
        parser = CatfileArgumentParser(
                description="cat"
            )
        parser.add_argument( 'filename' )
        args = parser.parse_args(command[1:])
        if not args.filename:
            raise CatfileUsageError(f'cat: filename is required, got {repr(args.filename)}')
        config_working_tree: str | Path | None = app_config.get("working_tree")
        if config_working_tree is None: # to make linter happy
            raise ValueError(f'execute git command: config.working_tree is required')
        working_tree = Path(config_working_tree).resolve()
        filepath = working_tree / args.filename
        try:
            filepath.resolve().relative_to(working_tree.resolve())
        except ValueError:
            raise Exception(f'cli: handle_command: cat: path is not within working tree: {filepath}')
        def fn(stdin_stream, stdout_stream, stderr_stream):
            with Path(filepath).open("rb") as f:
                while chunk := f.read(64 * 1024):
                    stdout_stream.write(chunk)
        return fn

    allowed = {
        'git': sanitize_git_command,
        'test': sanitize_test_command,
        'cat': sanitize_catfile_command,
    }

    if not isinstance(command,Iterable) or not ( len(command)>=1 ):
        raise Exception(f'cli: handle_command: wrong command format: {repr(command)}')
    command_first_arg = next(iter(command[:1]))

    sanitize_fn = allowed.get(command_first_arg,None)
    if not sanitize_fn:
        raise Exception(f'cli: handle_command: command not supported: {repr(command)}')

    return sanitize_fn(command,is_binary,app_config)





def handle_git_command(net_request_handler, event_data: dict, app_data: dict):

    def prep_payload(f):
        return f

    # def make_bytes_example(bytes):
    #     if bytes is None:
    #         return None
    #     return [ n for n in bytes[:65] ]

    def make_download_url(path_parts,job_id,filename):
        return f'{quote(path_parts[0])}/{quote(path_parts[1])}/{quote(job_id)}/{quote("stdout")}/{quote(filename)}'

    WebResponse = app_data.get('iface').get('WebResponse')
    call_cli_command_initiate = app_data.get('iface').get('cli_command_initiate')
    call_cli_initiate_from_function = app_data.get('iface').get('cli_initiate_from_function')
    call_cli_initiate_from_multiinput_function = app_data.get('iface').get('cli_initiate_from_multiinput_function')
    call_cli_command_get_job = app_data.get('iface').get('cli_command_get_job')
    call_cli_command_terminate_job = app_data.get('iface').get('cli_command_terminate_job')
    call_cli_command_get_job_stdout_reader = app_data.get('iface').get('cli_command_get_job_stdout_reader')
    call_cli_send_input = app_data.get('iface').get('cli_send_input')

    def handle_initiate_new_command(net_request_handler):

        def detect_binary_str_value(flag):
            if re.match(r'^\s*\d+\s*$',flag):
                return not not int(flag)
            elif re.match(r'^\s*(?:yes|true)\s*$',flag,flags=re.I):
                return True
            elif re.match(r'^\s*(?:no|false)\s*$',flag,flags=re.I):
                return False
            else:
                return not not flag

        # method = net_request_handler.command
        path_with_query = net_request_handler.path
        path_parsed = f'{urlparse(path_with_query).path}'
        path_parts = [ unquote(p) for p in path_parsed.split('/') ]
        params = parse_qs(urlparse(path_with_query).query)
        params_flattened = { key: values[-1] for key, values in params.items() }
        flag_is_binary = params_flattened.get('is_binary', "0")
        flag_is_binary = flag_is_binary.strip()
        flag_is_binary = detect_binary_str_value(flag_is_binary)
        flag_is_interactive = params_flattened.get('is_interactive', "0")
        flag_is_interactive = flag_is_interactive.strip()
        flag_is_interactive = detect_binary_str_value(flag_is_interactive)
        # params_flattened: example: { stdout_chunk_size: 8, stderr_chunk_size: 4, }
        # # Read Content-Length header
        # length = int(net_request_handler.headers["Content-Length"])
        # # Read exactly that many bytes
        # body = net_request_handler.rfile.read(length)
        # # Convert bytes -> str -> Python object
        body = net_request_handler.request_body.read()
        payload = json.loads(body)
        command = prep_payload(payload)
        try:
            command = sanitize_command( command, is_binary = flag_is_binary, app_config=app_data )
        except Exception as e:
            return WebResponse(
                status_code=403,
                content_type='application/json',
                body=json.dumps({'error':f'{e}'}, cls=JSONEncoder),
                headers=[],
            )

        job_dict = \
            call_cli_command_initiate(command,app_data,is_binary=flag_is_binary,is_interactive=flag_is_interactive,options=params_flattened) \
            if not callable(command) \
            else call_cli_initiate_from_function(command,[],BytesIO(b''),app_data,{},is_binary=flag_is_binary)
        job_id = job_dict.get('job_id')

        headers = []
        need_add_downloadurl = ( call_cli_command_get_job_stdout_reader(job_id,app_data) is not None )
        if need_add_downloadurl:
            filename = '%FILENAME%' # Path('%FILENAME%').name
            url_get_rawbytes = make_download_url(path_parts, job_id,
                                                 filename)  # f'{path_parts[0]}/{path_parts[1]}/{job_id}/rawbytes/{filename}'
            job_dict['download_url'] = url_get_rawbytes
            headers.append(('Location', f'{url_get_rawbytes}',))
        return WebResponse(
            status_code = 202,
            content_type = 'application/json',
            body = json.dumps(job_dict, cls=JSONEncoder),
            headers = headers,
        )

    def handle_job_status(net_request_handler):

        def parse_path(path_parts):
            # path_parts[0] == ''
            # path_parts[1] == 'command'
            # path_parts[2] == job_id
            job_id = path_parts[2]
            return job_id

        method = net_request_handler.command
        path_with_query = net_request_handler.path
        path_parsed = f'{urlparse(path_with_query).path}'
        path_parts = [ unquote(p) for p in path_parsed.split('/') ]
        job_id = None
        try:
            job_id = parse_path(path_parts)
        except:
            job_id = None
        if not job_id:
            return WebResponse(
                status_code = 404,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':f'handle_job_status: job_id not found: "{job_id}'}, cls=JSONEncoder),
                headers = [],
            )
        if method=='GET':
            job_dict = call_cli_command_get_job(job_id,app_data)
            headers = []
            need_add_downloadurl = ( call_cli_command_get_job_stdout_reader(job_id,app_data) is not None )
            if need_add_downloadurl:
                filename = '%FILENAME%' # Path('%FILENAME%').name
                url_get_rawbytes = make_download_url(path_parts,job_id,filename) # f'{path_parts[0]}/{path_parts[1]}/{job_id}/rawbytes/{filename}'
                job_dict['download_url'] = url_get_rawbytes
                headers.append(('Location',f'{url_get_rawbytes}',))
            return WebResponse(
                status_code = 200,
                content_type = 'application/json',
                body = json.dumps(job_dict, cls=JSONEncoder),
                headers = headers,
            )
        elif method=='TERM' or method=='DELETE':
            call_cli_command_terminate_job(job_id,app_data)
            return WebResponse(
                status_code = 204,
                content_type = 'application/json',
                body = json.dumps(None, cls=JSONEncoder),
                headers = [],
            )
        else:
            return WebResponse(
                status_code = 405,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':f'renderer for {method} {path_parsed} is not recognized'}, cls=JSONEncoder),
                headers = [],
            )


    def handle_send_stdin(net_request_handler):
        """Send one input line to a long-lived batch process (POST /command/{id}/stdin).

        This creates a NEW child job (see cli_proxy_caller.send_input) whose stdout
        is the process's framed response for this input. The response is returned as
        a 202 job dict with a download_url, exactly like a pipe participant, so the
        frontend attaches to it with the usual consume-before-await pattern."""

        def parse_path(path_parts):
            # path_parts[0] == ''
            # path_parts[1] == 'command'
            # path_parts[2] == job_id
            # path_parts[3] == 'stdin'
            return path_parts[2]

        path_with_query = net_request_handler.path
        path_parsed = f'{urlparse(path_with_query).path}'
        path_parts = [ unquote(p) for p in path_parsed.split('/') ]
        job_id = parse_path(path_parts)
        if not job_id:
            return WebResponse(
                status_code = 404,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':f'handle_send_stdin: job not found: {job_id}'}, cls=JSONEncoder),
                headers = [],
            )

        body = net_request_handler.request_body.read()
        payload = json.loads(body)
        inp = payload.get('input') if isinstance(payload, dict) else None
        if inp is None:
            return WebResponse(
                status_code = 400,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':'handle_send_stdin: "input" is required'}, cls=JSONEncoder),
                headers = [],
            )

        HTTP404 = app_data.get('iface').get('HTTP404')
        try:
            child_job_dict = call_cli_send_input(job_id, inp, app_data)
        except HTTP404:
            return WebResponse(
                status_code = 404,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':f'handle_send_stdin: job not found: {job_id}'}, cls=JSONEncoder),
                headers = [],
            )
        except Exception as e:
            # Parent not ready / not interactive / no convention: a caller error,
            # not a server error — surface it as 409 so the frontend can retry.
            return WebResponse(
                status_code = 409,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':f'{e}'}, cls=JSONEncoder),
                headers = [],
            )

        child_job_id = child_job_dict.get('job_id')
        headers = []
        filename = '%FILENAME%'
        url_get_rawbytes = make_download_url(path_parts, child_job_id, filename)
        child_job_dict['download_url'] = url_get_rawbytes
        headers.append(('Location', f'{url_get_rawbytes}',))
        return WebResponse(
            status_code = 202,
            content_type = 'application/json',
            body = json.dumps(child_job_dict, cls=JSONEncoder),
            headers = headers,
        )

    def handle_send_binary_data(net_request_handler):
        """Stream this job's stdout back to the caller (GET /command/{id}/stdout/{filename}).

        This is the *consumer* side of a pipe: the returned response body is the
        job's live stdout, streamed with `Transfer-Encoding: chunked`. Callers
        must start this GET (and begin reading the body) *before* awaiting the
        job's completion promise, otherwise the job fills its OS pipe buffer and
        blocks. See docs/streaming-jobs.md."""

        def parse_path(path_parts):
            # path_parts[0] == ''
            # path_parts[1] == 'command'
            # path_parts[2] == job_id
            # path_parts[3] == 'rawbytes'
            # path_parts[4] == filename # <- useless, only helps browser derive file name if this is saved directly
            job_id = path_parts[2]
            return job_id

        # method = net_request_handler.command
        path_with_query = net_request_handler.path
        path_parsed = f'{urlparse(path_with_query).path}'
        path_parts = [ unquote(p) for p in path_parsed.split('/') ]
        params = parse_qs(urlparse(path_with_query).query)
        params_flattened = { key: values[-1] for key, values in params.items() }
        job_id = None
        try:
            job_id = parse_path(path_parts)
        except:
            job_id = None, None
        if not job_id:
            return WebResponse(
                status_code = 404,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':f'handle_send_binary_data: job not found: {job_id}'}, cls=JSONEncoder),
                headers = [],
            )
        options = params_flattened
        job_stdout_reader = call_cli_command_get_job_stdout_reader(job_id,app_data)
        if not job_stdout_reader:
            return WebResponse(
                status_code = 415,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':f'job does not provide reader, maybe it was launched in non-binary (text) mode? {job_id}'}, cls=JSONEncoder),
                headers = [],
            )
        output_file_obj = job_stdout_reader()
        if not output_file_obj:
            return WebResponse(
                status_code = 415,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':f'job does not provide reader, maybe it was launched in non-binary (text) mode? {job_id}'}, cls=JSONEncoder),
                headers = [],
            )
        job_dict = call_cli_command_get_job(job_id, app_data)
        # if not job_dict:
        #     return WebResponse(
        #         status_code = 415,
        #         content_type = 'application/json',
        #         body = json.dumps({'status':'error','error':f'job not found, is it still alive? {job_id}'}, cls=JSONEncoder),
        #         headers = [],
        #     )
        is_binary = job_dict.get('is_binary',True) if job_dict else True
        headers = []
        headers.append(( 'Cache-control',       'no-cache',    ))
        headers.append(( 'Connection',          'keep-alive',  ))
        headers.append(( 'Transfer-Encoding',   'chunked',     ))
        # data = binary_data_reader()
        return WebResponse(
            is_stream = True,
            status_code = 200,
            content_type = 'application/octet-stream' if is_binary else 'text/plain',
            body = output_file_obj,
            headers = headers,
            is_binary = is_binary,
            options = options,
        )

    def handle_pipe_binary_data(net_request_handler):
        """Attach the next pipe participant to this job's stdout (PUT /command/{id}/stdout/...).

        Grabs the job's `stdout_reader` and passes it as `inp` to
        `initiate_from_function(...)`, which starts a *new* job (the consumer) that
        reads the producer's stdout as its stdin. The producer and consumer run
        concurrently. Response is HTTP 202 with a job dict containing the new job id.

        This is the backend's "consume before await" step: by handing the
        producer's output to a consumer now, the producer can keep writing without
        blocking on a full pipe. See docs/streaming-jobs.md."""

        def parse_path(path_parts):
            # path_parts[0] == ''
            # path_parts[1] == 'command'
            # path_parts[2] == job_id
            # path_parts[3] == 'rawbytes'
            # path_parts[4] == filename # <- useless, only helps browser derive file name if this is saved directly
            job_id = path_parts[2]
            return job_id

        # method = net_request_handler.command
        path_with_query = net_request_handler.path
        path_parsed = f'{urlparse(path_with_query).path}'
        path_parts = [ unquote(p) for p in path_parsed.split('/') ]
        params = parse_qs(urlparse(path_with_query).query)
        params_flattened = { key: values[-1] for key, values in params.items() }
        job_id = None
        try:
            job_id = parse_path(path_parts)
        except:
            job_id = None, None
        if not job_id:
            return WebResponse(
                status_code = 404,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':f'handle_send_binary_data: job not found: {job_id}'}, cls=JSONEncoder),
                headers = [],
            )
        options = params_flattened
        output_reader = call_cli_command_get_job_stdout_reader(job_id,app_data)
        output_file_obj = output_reader()
        if not output_file_obj:
            return WebResponse(
                status_code = 404,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':f'job does not provide reader, maybe it was launched in non-binary (text) mode? {job_id}'}, cls=JSONEncoder),
                headers = [],
            )
        # job_dict = call_cli_command_get_job(job_id, app_data)
        # is_binary = job_dict.get('is_binary',None)

        # # Read Content-Length header
        # length = int(net_request_handler.headers["Content-Length"])
        # # Read exactly that many bytes
        # body = net_request_handler.rfile.read(length)
        # # Convert bytes -> str -> Python object
        body = net_request_handler.request_body.read()
        payload = json.loads(body)
        arg_command, args_rest = payload[0], payload[1:]

        next_processor_in_pipe = app_data.get('iface',{}).get('output_postprocessors',{}).get(arg_command,None)

        if not next_processor_in_pipe:
            return WebResponse(
                status_code = 404,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':f'handle_send_binary_data: pipe processor: {arg_command}'}, cls=JSONEncoder),
                headers = [],
            )

        job_dict = call_cli_initiate_from_function(next_processor_in_pipe,args_rest,output_file_obj,app_data,{})

        job_id = job_dict.get('job_id')

        headers = []
        need_add_downloadurl = True # ( call_cli_command_get_job_stdout_reader(job_id,app_data) is not None )
        if need_add_downloadurl:
            filename = Path('%FILENAME%').name
            url_get_rawbytes = make_download_url(path_parts, job_id,
                                                 filename)  # f'{path_parts[0]}/{path_parts[1]}/{job_id}/rawbytes/{filename}'
            job_dict['download_url'] = url_get_rawbytes
            headers.append(('Location', f'{url_get_rawbytes}',))
        return WebResponse(
            status_code = 202,
            content_type = 'application/json',
            body = json.dumps(job_dict, cls=JSONEncoder),
            headers = headers,
        )

    def handle_join(net_request_handler):
        """Attach one multi-input participant to N producers' stdout (POST /command/join).

        Body: { "inputs": [jobId1, jobId2, ...], "processor": "diff", "args": [...] }.
        Grabs each producer's stdout_reader and passes the resulting list of
        streams as the participant's single input list. Response is HTTP 202 with
        a job dict (new job id + download_url). See docs/streaming-jobs.md.
        """

        def error_response(status_code, message):
            return WebResponse(
                status_code=status_code,
                content_type='application/json',
                body=json.dumps({'error': message}, cls=JSONEncoder),
                headers=[],
            )

        path_with_query = net_request_handler.path
        path_parsed = f'{urlparse(path_with_query).path}'
        path_parts = [ unquote(p) for p in path_parsed.split('/') ]

        body = net_request_handler.request_body.read()
        try:
            payload = json.loads(body)
        except Exception:
            payload = None
        if not isinstance(payload, dict):
            return error_response(400, 'handle_join: request body must be a JSON object')

        input_ids = payload.get('inputs')
        processor_name = payload.get('processor')
        args_rest = payload.get('args', [])

        if not isinstance(input_ids, list) or not input_ids:
            return error_response(400, 'handle_join: "inputs" must be a non-empty list of job ids')
        if not processor_name:
            return error_response(400, 'handle_join: "processor" is required')

        input_streams = []
        for job_id in input_ids:
            reader = call_cli_command_get_job_stdout_reader(job_id, app_data)
            if not reader:
                return error_response(415, f'handle_join: job does not provide reader: {job_id}')
            input_streams.append(reader())

        processor = app_data.get('iface', {}).get('output_postprocessors', {}).get(processor_name, None)
        if not processor:
            return error_response(404, f'handle_join: output postprocessor not found: {processor_name}')

        job_dict = call_cli_initiate_from_multiinput_function(processor, args_rest, input_streams, app_data, {})

        job_id = job_dict.get('job_id')
        headers = []
        filename = '%FILENAME%'
        url_get_rawbytes = make_download_url(path_parts, job_id, filename)
        job_dict['download_url'] = url_get_rawbytes
        headers.append(('Location', f'{url_get_rawbytes}',))
        return WebResponse(
            status_code = 202,
            content_type = 'application/json',
            body = json.dumps(job_dict, cls=JSONEncoder),
            headers = headers,
        )

    path_with_query = net_request_handler.path
    path_parsed = f'{urlparse(path_with_query).path}'
    method = net_request_handler.command
    renderer = None
    try:
        if method=='POST' and path_parsed=='/command':
            renderer = handle_initiate_new_command
        elif method=='POST' and path_parsed=='/command/join':
            renderer = handle_join
        elif path_parsed.startswith('/command/'):
            if method=='GET' and re.match(r'^/command/[^/]*/stdout\b.*',path_parsed):
                renderer = handle_send_binary_data
            elif method == 'PUT' and re.match(r'^/command/[^/]*/stdout\b.*', path_parsed):
                renderer = handle_pipe_binary_data
            elif method == 'POST' and re.match(r'^/command/[^/]*/stdin$', path_parsed):
                renderer = handle_send_stdin
            else:
                renderer = handle_job_status
        if not renderer:
            return WebResponse(
                status_code = 405,
                content_type = 'application/json',
                body = json.dumps({'status':'error','error':f'renderer for {method} {path_parsed} is not recognized'}, cls=JSONEncoder),
                headers = [],
            )
        return renderer(net_request_handler)

    except Exception as e:
        raise
