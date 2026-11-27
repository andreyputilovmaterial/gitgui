

from urllib.parse import urlparse, unquote #, parse_qs # to detect path within endpoints
import json # for responding, obviously
from pathlib import Path # for resolving paths to resources
import os # accessing physical files - gitignore, gitattributes, working tree path, git directory path...
import subprocess # execute git rev-parse


from .common_functions import JSONEncoder, get_matching_endpoint











def not_found(net_request_handler, event_data: dict, app_data: dict):
    WebResponse = app_data.get('iface').get('WebResponse')
    path_with_query = net_request_handler.path
    path_parsed = f'{urlparse(path_with_query).path}'
    payload = {'status':'error','error':f'Can\'t handle repo endpoint, path or resource not found: {path_parsed}'}
    return WebResponse(
        status_code = 404,
        content_type = 'application/json',
        body = json.dumps(payload, cls=JSONEncoder),
        headers = [],
    )



def handle_gitignore(net_request_handler, event_data: dict, app_data: dict):
    def read(fname):
        if not Path(fname).is_file():
            raise FileNotFoundError(f'{fname}": file not found"')
        with open(fname,'r',encoding='utf-8') as f:
            txt = f.read()
            return txt
    def write(fname,txt):
        with open(fname,'w',encoding='utf-8') as f:
            txt = f.write(txt)
            return txt
    WebResponse = app_data.get('iface').get('WebResponse')
    fname = Path(app_data.get("git_directory")).resolve() / 'info' / 'exclude'
    method = net_request_handler.command
    if method=='GET':
        payload = read(fname)
        return WebResponse(
            status_code = 200,
            content_type = 'application/json',
            body = json.dumps(payload, cls=JSONEncoder),
            headers = [],
        )
    elif method=='PUT':
        # # Read Content-Length header
        # length = int(net_request_handler.headers["Content-Length"])
        # # Read exactly that many bytes
        # body = net_request_handler.rfile.read(length)
        # # Convert bytes -> str -> Python object
        body = net_request_handler.request_body.read()
        payload = json.loads(body)
        txt = payload
        txt = write(fname,txt), [], 200
        payload = '' # txt
        return WebResponse(
            status_code = 200,
            content_type = 'application/json',
            body = json.dumps(payload, cls=JSONEncoder),
            headers = [],
        )
    elif method=='HEAD':
        if not Path(fname).is_file():
            raise FileNotFoundError(f'{fname}": file not found"')
        fsize = os.path.getsize(fname)
        payload = ''
        return WebResponse(
            status_code = 200,
            content_type = 'application/json',
            body = json.dumps(payload, cls=JSONEncoder),
            headers = ('Content-Length',str(fsize),),
        )
    else:
        return WebResponse(
            status_code = 405,
            content_type = 'application/json',
            body = json.dumps('', cls=JSONEncoder),
            headers = [],
        )

def handle_gitattributes(net_request_handler, event_data: dict, app_data: dict):
    def read(fname):
        if not Path(fname).is_file():
            raise FileNotFoundError(f'{fname}": file not found"')
        with open(fname,'r',encoding='utf-8') as f:
            txt = f.read()
            return txt
    def write(fname,txt):
        with open(fname,'w',encoding='utf-8') as f:
            txt = f.write(txt)
            return txt
    WebResponse = app_data.get('iface').get('WebResponse')
    fname = Path(app_data.get("git_directory")).resolve() / 'info' / 'attributes'
    method = net_request_handler.command
    if method=='GET':
        payload = read(fname)
        return WebResponse(
            status_code = 200,
            content_type = 'application/json',
            body = json.dumps(payload, cls=JSONEncoder),
            headers = [],
        )
    elif method=='PUT':
        # # Read Content-Length header
        # length = int(net_request_handler.headers["Content-Length"])
        # # Read exactly that many bytes
        # body = net_request_handler.rfile.read(length)
        # # Convert bytes -> str -> Python object
        body = net_request_handler.request_body.read()
        payload = json.loads(body)
        txt = payload
        write(fname,txt)
        payload = '' # txt
        return WebResponse(
            status_code = 200,
            content_type = 'application/json',
            body = json.dumps(payload, cls=JSONEncoder),
            headers = [],
        )
    elif method=='HEAD':
        if not Path(fname).is_file():
            raise FileNotFoundError(f'{fname}": file not found"')
        fsize = os.path.getsize(fname)
        payload = ''
        return WebResponse(
            status_code = 200,
            content_type = 'application/json',
            body = json.dumps(payload, cls=JSONEncoder),
            headers = ('Content-Length',str(fsize),),
        )
    else:
        return WebResponse(
            status_code = 405,
            content_type = 'application/json',
            body = json.dumps('', cls=JSONEncoder),
            headers = [],
        )

def handle_is_git_repo(net_request_handler, event_data: dict, app_data: dict):
    WebResponse = app_data.get('iface').get('WebResponse')
    def pend_git_repo_status():
        def sanitize_command(command):
            args = [*command]
            assert args[0]=='git', f'Not a git command'
            git_dir = Path(app_data.get("git_directory")).resolve()
            working_tree = Path(app_data.get("working_tree")).resolve()
            args = [args[0],'--git-dir',git_dir,'--work-tree',working_tree,'--no-pager',*args[1:]]
            return args
        # I am not making it async - should not take long to execute
        result = subprocess.run(
            sanitize_command(['git','rev-parse','--show-toplevel']),
            capture_output=True,
            text=True,
            check=False,
        )
        if result.returncode==128:
            return False
        elif not not result.stderr and len(result.stderr.strip())>0:
            return False
        elif result.returncode==0 and not not result.stdout and len(result.stdout.strip())>0:
            return True
        else:
            return result.returncode==0
    method = net_request_handler.command
    if method=='HEAD' or method=='GET':
        payload = ''
        if pend_git_repo_status():
            return WebResponse(
                status_code = 200,
                content_type = 'application/json',
                body = json.dumps(payload, cls=JSONEncoder),
                headers = [],
            )
        else:
            return WebResponse(
                status_code = 400,
                content_type = 'application/json',
                body = json.dumps(payload, cls=JSONEncoder),
                headers = [],
            )
    else:
        return WebResponse(
            status_code = 405,
            content_type = 'application/json',
            body = json.dumps('', cls=JSONEncoder),
            headers = [],
        )

def handle_fspath(net_request_handler, event_data: dict, app_data: dict):
    path_fs = Path(event_data['path_fs']).resolve()
    WebResponse = app_data.get('iface').get('WebResponse')
    method = net_request_handler.command
    if method=='HEAD':
        if not path_fs.exists():
            return WebResponse(
                status_code = 404,
                content_type = 'application/json', body = json.dumps('', cls=JSONEncoder), headers = [],
            )
        if not path_fs.is_dir():
            return WebResponse(
                status_code = 404,
                content_type = 'application/json', body = json.dumps('', cls=JSONEncoder), headers = [],
            )
        if not os.access(path_fs, os.R_OK):
            return WebResponse(
                status_code = 403,
                content_type = 'application/json', body = json.dumps('', cls=JSONEncoder), headers = [],
            )
        return WebResponse(
            status_code = 200,
                content_type = 'application/json', body = json.dumps('', cls=JSONEncoder), headers = [],
        )
    elif method=='GET':
        return WebResponse(
            status_code = 405,
                content_type = 'application/json', body = json.dumps('', cls=JSONEncoder), headers = [],
        )
    elif method=='POST':
        raise NotImplementedError('not implemented')
    elif method=='PUT':
        return WebResponse(
            status_code = 405,
                content_type = 'application/json', body = json.dumps('', cls=JSONEncoder), headers = [],
        )
    elif method=='DELETE':
        return WebResponse(
            status_code = 403,
                content_type = 'application/json', body = json.dumps('', cls=JSONEncoder), headers = [],
        )
    else:
        return WebResponse(
            status_code = 405,
                content_type = 'application/json', body = json.dumps('', cls=JSONEncoder), headers = [],
        )



def handle_fspath_worktingree(net_request_handler, event_data: dict, app_data: dict):
    path_fs = Path(app_data.get("working_tree")).resolve()
    event_data['path_fs'] = path_fs
    return handle_fspath(net_request_handler, event_data, app_data)

def handle_fspath_gitdirectory(net_request_handler, event_data: dict, app_data: dict):
    path_fs = Path(app_data.get("git_directory")).resolve()
    event_data['path_fs'] = path_fs
    return handle_fspath(net_request_handler, event_data, app_data)

def handle_fspath_gitdirectory_parent(net_request_handler, event_data: dict, app_data: dict):
    path_fs = Path(app_data.get("git_directory_location")).resolve()
    event_data['path_fs'] = path_fs
    return handle_fspath(net_request_handler, event_data, app_data)

def handle_git_list_pack_files(net_request_handler, event_data: dict, app_data: dict):
    WebResponse = app_data.get('iface').get('WebResponse')
    method = net_request_handler.command
    path_git_repo = Path(app_data.get("git_directory")).resolve()
    path_fs = path_git_repo / 'objects' / 'pack'
    if method=='GET':
        files = [ f'{f.relative_to(path_git_repo)}' for f in path_fs.rglob("*.idx") ]
        return WebResponse(
            status_code = 200,
                content_type = 'application/json', body = json.dumps(files, cls=JSONEncoder), headers = [],
        )
    else:
        return WebResponse(
            status_code = 405,
                content_type = 'application/json', body = json.dumps('', cls=JSONEncoder), headers = [],
        )


endpoints = {
    # for each path, we need to know: 1. which command to execute, 2. how to process results (note: command is platform-dependent)
    '/is-git-repo': handle_is_git_repo,
    '/gitignore': handle_gitignore, # .git/info/exclude
    '/gitattributes': handle_gitattributes, # .git/info/attributes
    '/existence-working-tree': handle_fspath_worktingree,
    '/existence-git-directory': handle_fspath_gitdirectory_parent,
    '/git-ls-pack-files': handle_git_list_pack_files,
}

def handle_request_repo_endpoint(net_request_handler, event_data: dict, app_data: dict):
    path_with_query = net_request_handler.path
    path_parsed = f'{urlparse(path_with_query).path}'
    path = path_parsed.split('/')
    if len(path)>=3 and path[0]=='':
        path = '/'.join([ unquote(p) for p in ['']+path[2:] ])
        renderer = get_matching_endpoint(path,endpoints) or not_found
    else:
        renderer = not_found
    try:
        return renderer(net_request_handler, event_data, app_data)
    except FileNotFoundError:
        return not_found(net_request_handler, event_data, app_data)
    except Exception as e:
        raise e # for readability - to make it clear any exception normally passes up to webserver engine
