


import argparse
import json
import traceback, sys
from datetime import datetime
from importlib import resources
from dataclasses import dataclass
from pathlib import Path








from src.frontend.endpoints_html_paths.template.minify_assets import minify_js, minify_css
from src.frontend.bundler_engine.lib.py_js_bundler.src.run import process as pack_js



# STDOUT_COLOR_RED = "\033[91m"
STDOUT_COLOR_RED = "\033[31m"
STDOUT_COLOR_RESET = "\033[0m"
STDOUT_COLOR_GREEN = "\033[32m"


# def wrap_argparse_coloroutputs(Classname):
#     class Arg(Classname):
#





def sanitize(input):
    return f'{input}'.replace(r'"""',r'\"""')





@dataclass
class Resource:
    filename: str
    payload: str
    is_binary: bool = False





def scan_folder(path,is_binary=False):
    """Use this to generate the test_program_files_data """
    root = Path(path)
    excluded = {".git", "__pycache__",".DS_Store"}

    files_data = []


    for path in root.rglob("*"):
        def norm(path):
            return f'{path}'.replace('\\','/')
        if path.is_file():
            if any(part in excluded for part in path.parts):
                continue
            try:
                rel_path = path.relative_to(root)
                content = None
                try:
                    if not is_binary:
                        content = path.read_text(encoding="utf-8")
                    else:
                        with open(path,'rb') as f:
                            content = f.read()
                except Exception as e:
                    print(f'Failed reading {path}: {e}',file=sys.stdout)
                    content = None

                files_data.append((norm(str(rel_path)), content))
            except Exception as e:
                print(f'Failed processing {path}: {e}',file=sys.stdout)
                raise e

    return files_data




def build_normalize_css() -> Resource:
    txt = resources.files("src.frontend.endpoints_html_paths.template.templates").joinpath("normalize.css").read_text('utf-8')
    txt = minify_css(txt)
    return [
            Resource(
            filename = "normalize.css",
            payload = txt
        ),
    ]

def build_common_css() -> Resource:
    txt = ''
    txt += resources.files("src.frontend.endpoints_html_paths.template.templates").joinpath("common.css").read_text('utf-8')
    # txt += resources.files("src.frontend.endpoints_html_paths.template.templates").joinpath("project_specific.css").read_text('utf-8')
    txt = minify_css(txt)
    return [
        Resource(
            filename = "common.css",
            payload = txt
        ),
    ]

def build_projectspecific_css() -> Resource:
    txt = ''
    txt += resources.files("src.frontend").joinpath("project_specific.css").read_text('utf-8')
    txt = minify_css(txt)
    return [
        Resource(
            filename = "project-specific.css",
            payload = txt
        ),
    ]

def build_common_js() -> Resource:
    txt = ''
    txt += resources.files("src.frontend.endpoints_html_paths.template.templates").joinpath("common.js").read_text('utf-8')
    # txt += resources.files("src.frontend.endpoints_html_paths.template.templates").joinpath("app.js").read_text('utf-8')
    txt = minify_js(txt)
    return [
        Resource(
            filename = "common.js",
            payload = txt
        ),
    ]

def build_vendorlibs() -> Resource:
    def build_resource_vue():
        txt_vue = ''
        # # uncomment for dev build
        # txt_vue += resources.files("src.frontend.assets_vendor_libs.vue").joinpath("vue.global.js").read_text('utf-8')
        # # # uncomment for prod build
        # # txt_vue += resources.files("src.frontend.assets_vendor_libs.vue").joinpath("vue.runtime.global.prod.js").read_text('utf-8')
        # # txt_vue = pack_js('./src/frontend/template/vendor/vue/vue.global.js')
        # # # txt_vue = pack_js('./src/frontend/template/vendor/vue/vue.runtime.global.prod.js')
        # uncomment for dev build
        txt_vue += resources.files("src.frontend.assets_vendor_libs.vue").joinpath("vue.esm-browser.js").read_text('utf-8')
        txt_vue = minify_js(txt_vue)
        return txt_vue
    def build_resource_marked():
        txt_marked = ''
        txt_marked += resources.files("src.frontend.assets_vendor_libs").joinpath("marked.umd.min.js").read_text('utf-8')
        txt_marked = minify_js(txt_marked)
        return txt_marked
    def build_resource_dompurify():
        txt_dompurify = ''
        txt_dompurify += resources.files("src.frontend.assets_vendor_libs").joinpath("purify.min.js").read_text('utf-8')
        txt_dompurify = minify_js(txt_dompurify)
        return txt_dompurify
    def build_resource_vue_router():
        txt_vue_router = ''
        txt_vue_router += resources.files("src.frontend.assets_vendor_libs.vue_router").joinpath("vue-router.browser.js").read_text('utf-8')
        txt_vue_router = minify_js(txt_vue_router)
        return txt_vue_router
    def build_resource_fonts_ibmplexsans():
        src = None
        dt = datetime.now()
        with resources.as_file(resources.files("src.frontend.assets_vendor_libs")) as f:
            src = Path(f) / 'fonts' / 'ibm-plex-sans'
            src = f'{src}'
            files = scan_folder(src,is_binary=True)
        result = []
        return [] \
            + [
                    Resource(filename=Path('vendorlibs/fonts/ibm-plex-sans') / file[0],payload=file[1],is_binary=True) \
                for file in files
            ] \
            + [
                Resource(filename="vendorlibs/fonts/ibm-plex-sans/_ASSETS_BUNDLED_PY.py",payload=f"\n\n# auto-generated: {dt}\n\n_ASSETS_VENDORLIBS_FONTS_IBMPLEXSANS = {repr(files)}\n")
            ]
    def build_resource_fonts_ibmplexmono():
        src = None
        dt = datetime.now()
        with resources.as_file(resources.files("src.frontend.assets_vendor_libs")) as f:
            src = Path(f) / 'fonts' / 'ibm-plex-mono'
            src = f'{src}'
            files = scan_folder(src,is_binary=True)
        result = []
        return [] \
            + [
                    Resource(filename=Path('vendorlibs/fonts/ibm-plex-mono') / file[0],payload=file[1],is_binary=True) \
                for file in files
            ] \
            + [
                Resource(filename="vendorlibs/fonts/ibm-plex-mono/_ASSETS_BUNDLED_PY.py",payload=f"\n\n# auto-generated: {dt}\n\n_ASSETS_VENDORLIBS_FONTS_IBMPLEXMONO = {repr(files)}\n")
            ]
    def build_resource_fonts_remixicon():
        src = None
        dt = datetime.now()
        with resources.as_file(resources.files("src.frontend.assets_vendor_libs")) as f:
            src = Path(f) / 'fonts' / 'remixicon'
            src = f'{src}'
            files = scan_folder(src,is_binary=True)
        result = []
        return [] \
            + [
                    Resource(filename=Path('vendorlibs/fonts/remixicon') / file[0],payload=file[1],is_binary=True) \
                for file in files
            ] \
            + [
                Resource(filename="vendorlibs/fonts/remixicon/_ASSETS_BUNDLED_PY.py",payload=f"\n\n# auto-generated: {dt}\n\n_ASSETS_VENDORLIBS_FONTS_REMIXICON = {repr(files)}\n")
            ]
    result = [
        Resource(
            filename = "vendorlibs/vue.js",
            payload = build_resource_vue()
        ),
        Resource(
            filename = "vendorlibs/marked.js",
            payload = build_resource_marked()
        ),
        Resource(
            filename = "vendorlibs/dompurify.js",
            payload = build_resource_dompurify()
        ),
        Resource(
            filename = "vendorlibs/vue-router.js",
            payload = build_resource_vue_router()
        ),
    ]
    result += build_resource_fonts_ibmplexsans()
    result += build_resource_fonts_ibmplexmono()
    result += build_resource_fonts_remixicon()
    return result



def build_app_js() -> Resource:
    # txt = ''
    # txt += resources.files("src.frontend.app_js").joinpath("app.js").read_text('utf-8')
    txt = pack_js('./src/frontend/app_js/src/app.js')
    txt = minify_js(txt)
    return [
        Resource(
            filename = "app.js",
            payload = txt
        ),
    ]

# def build_app_css() -> Resource:
#     txt = ''
#     txt += resources.files("src.frontend.app_js.src").joinpath("components.css").read_text('utf-8')
#     txt += resources.files("src.frontend.app_js.src").joinpath("app.css").read_text('utf-8')
#     txt = minify_css(txt)
#     return [
#         Resource(
#             filename = "app.css",
#             payload = txt
#         ),
#     ]




def build_html_template() -> Resource:
    # TEMPLATE_HTML_COPYBANNER = resources.files("src.frontend.endpoints_html_paths.template.templates").joinpath("copybanner.html").read_text('utf-8')
    TEMPLATE_HTML_TABLE_BEGIN = resources.files("src.frontend.endpoints_html_paths.template.templates").joinpath("table_begin.html").read_text('utf-8')
    TEMPLATE_HTML_TABLE_END = resources.files("src.frontend.endpoints_html_paths.template.templates").joinpath("table_end.html").read_text('utf-8')
    TEMPLATE_HTML_BEGIN = resources.files("src.frontend.endpoints_html_paths.template.templates").joinpath("html_begin.html").read_text('utf-8')
    TEMPLATE_HTML_END = resources.files("src.frontend.endpoints_html_paths.template.templates").joinpath("html_end.html").read_text('utf-8')
    f = ''
    f += '\n\n'
    f += 'TEMPLATE_HTML_BEGIN = r"""\n'+sanitize(TEMPLATE_HTML_BEGIN)+'\n"""\n\n'
    # f += 'TEMPLATE_HTML_END = r"""\n'+sanitize(TEMPLATE_HTML_END.replace(
    #         '{{TEMPLATE_HTML_COPYBANNER}}', TEMPLATE_HTML_COPYBANNER
    #     ))+'\n"""\n\n'
    f += 'TEMPLATE_HTML_END = r"""\n'+sanitize(TEMPLATE_HTML_END)+'\n"""\n\n'
    f += 'TEMPLATE_HTML_TABLE_BEGIN = r"""\n'+sanitize(TEMPLATE_HTML_TABLE_BEGIN)+'\n"""\n\n'
    f += 'TEMPLATE_HTML_TABLE_END = r"""\n'+sanitize(TEMPLATE_HTML_TABLE_END)+'\n"""\n\n'
    return [
        Resource(
            filename = "TEMPLATE.py",
            payload = f
        ),
        Resource(
            filename = "__init__.py",
            payload = ''
        ),
    ]

def build_blank() -> Resource:
    return [
        Resource(
            filename = "__init__.py",
            payload = ''
        ),
    ]

renderers = {
    'blank': build_blank,
    'normalize.css': build_normalize_css,
    'common_css': build_common_css,
    'projectspecific_css': build_projectspecific_css,
    'common_js': build_common_js,
    'app_js': build_app_js,
    # 'app_css': build_app_css,
    'vendor-libs': build_vendorlibs,
    'src_template': build_html_template,
}





def call_build_program(*argcs,**kwargs):
    time_start = datetime.now()
    script_name = 'html-template build'

    parser = argparse.ArgumentParser(
        description="Produce html template",
        prog='htmltemplate --program build'
    )
    parser.add_argument(
        '--resource',
        help='resource',
        type=str,
        choices = dict.keys(renderers),
        required=True
    )
    parser.add_argument(
        '--dest',
        help='Set dest location',
        type=str,
        required=False
    )
    # args = None
    # args_rest = None
    # if( ('arglist_strict' in config) and (not config['arglist_strict']) ):
    #     args, args_rest = parser.parse_known_args()
    # else:
    args = None
    try:
        args = parser.parse_args(*argcs,**kwargs)
    except SystemExit as e:
        print(f'{STDOUT_COLOR_RED}Error: Invalid command-line arguments{STDOUT_COLOR_RESET}',file=sys.stderr)
        raise e

    res_processed = None
    if args.resource:
        res_processed = f'{args.resource}'

    out_path = None
    if args.dest:
        out_path = Path(args.dest).resolve()

    print(f'{script_name}: script started at {time_start}')

    renderer = renderers.get(res_processed,None)
    results = None
    if not renderer:
        raise Exception(f'Can\'t build given resource and find handler: {res_processed}')
    try:
        print(f'{script_name}: building {res_processed}...')
        results = renderer()
    except Exception as e:
        print(f'{STDOUT_COLOR_RED}Failed when building {res_processed}: {e}{STDOUT_COLOR_RESET}',file=sys.stderr)
        raise e

    for result in results:
        result_fname = Path(out_path) / result.filename
        try:
            print('{script_name}: saving as "{fname}"'.format(fname=result_fname,script_name=script_name))
            result_fname.parent.mkdir(parents=True, exist_ok=True)
            with open(result_fname, 'wb' if result.is_binary else 'w', encoding=None if result.is_binary else 'utf-8') as outfile:
                outfile.write(result.payload)
        except Exception as e:
            print(f'{STDOUT_COLOR_RED}processing resource failed!{STDOUT_COLOR_RESET}',file=sys.stdout)
            print(f'{STDOUT_COLOR_RED}file: {result.filename}{STDOUT_COLOR_RESET}',file=sys.stdout)
            print(f'{STDOUT_COLOR_RED}path: {result_fname}{STDOUT_COLOR_RESET}',file=sys.stdout)
            print(f'{STDOUT_COLOR_RED}is_binary: {result.is_binary}{STDOUT_COLOR_RESET}',file=sys.stdout)
            print(f'repr: {repr(result.payload)}',file=sys.stdout)
            raise e

    time_finish = datetime.now()
    print(f'{script_name}: {STDOUT_COLOR_GREEN}finished at {time_finish} (elapsed {time_finish-time_start}){STDOUT_COLOR_RESET}')



def call_bundle_program(*argcs,**kwargs):
    time_start = datetime.now()
    script_name = 'build helper'

    parser = argparse.ArgumentParser(
        description="Produce py",
        prog='htmltemplate --program bundle-file-into-py'
    )
    parser.add_argument(
        '--varname',
        help='varname',
        type=str,
        required=True
    )
    # args = None
    # args_rest = None
    # if( ('arglist_strict' in config) and (not config['arglist_strict']) ):
    #     args, args_rest = parser.parse_known_args()
    # else:
    args = None
    try:
        args = parser.parse_args(*argcs,**kwargs)
    except SystemExit as e:
        print(f'{STDOUT_COLOR_RED}Error: Invalid command-line arguments{STDOUT_COLOR_RESET}',file=sys.stderr)
        raise e

    txt = sys.stdin.buffer.read().decode(encoding='utf-8')

    # print(f'{script_name}: script started at {time_start}')

    result = f'''
# THIS IS AUTO_GENERATED
# updated {time_start}

{args.varname} = {repr(txt)}

'''

    sys.stdout.buffer.write(result.encode(encoding='utf-8'))

    time_finish = datetime.now()
    # print(f'{script_name}: {STDOUT_COLOR_GREEN}finished at {time_finish} (elapsed {time_finish-time_start}){STDOUT_COLOR_RESET}')



def call_bundle_json_program(*argcs,**kwargs):
    """Bundle a JSON file into a generated Python module as a *structured object*.

    There are two ways a JSON data file could be embedded for the program:

    1. Read the file's literal contents and store them as a string in the
       generated module (``bundle-file-into-py``); the importer then has to
       ``json.loads`` that string at runtime.
    2. Parse the JSON during the build step and write the resulting Python
       object via ``repr`` into the generated module; the importer then just
       imports a native ``dict``/``list`` — no runtime parsing.

    For a tree this tiny both are effectively free (runtime JSON parsing would
    be ~0 ms). Approach #2 is still preferred: the parse cost moves to build
    time, and the runtime import is a plain Python object with near-zero
    overhead. This program implements approach #2.
    """
    time_start = datetime.now()
    script_name = 'build helper'

    parser = argparse.ArgumentParser(
        description="Produce py from json",
        prog='htmltemplate --program bundle-json-into-py'
    )
    parser.add_argument(
        '--varname',
        help='varname',
        type=str,
        required=True
    )
    args = None
    try:
        args = parser.parse_args(*argcs,**kwargs)
    except SystemExit as e:
        print(f'{STDOUT_COLOR_RED}Error: Invalid command-line arguments{STDOUT_COLOR_RESET}',file=sys.stderr)
        raise e

    txt = sys.stdin.buffer.read().decode(encoding='utf-8')
    data = json.loads(txt)

    result = f'''
# THIS IS AUTO_GENERATED
# updated {time_start}

{args.varname} = {repr(data)}

'''

    sys.stdout.buffer.write(result.encode(encoding='utf-8'))

    time_finish = datetime.now()
    # print(f'{script_name}: {STDOUT_COLOR_GREEN}finished at {time_finish} (elapsed {time_finish-time_start}){STDOUT_COLOR_RESET}')


def call_bundle_license_files_program(*argcs, **kwargs):
    """Bundle vendored license files into a generated Python module.

    Reads the component & license registry JSON from stdin, loads each
    component's ``license_local`` file from disk, and writes a module that
    defines a ``<varname>`` list. Each entry is ``{path, url, get_payload}``
    where ``get_payload`` is a module-level function returning the file's text.
    The text lives inside the function bodies (via ``repr``), so it is not
    materialized at import time - only when an endpoint calls ``get_payload()``
    to actually serve a license.
    """
    time_start = datetime.now()

    parser = argparse.ArgumentParser(
        description='Produce py from license files',
        prog='build_templates --program bundle-license-files-into-py',
    )
    parser.add_argument(
        '--varname',
        help='varname',
        type=str,
        required=True
    )
    args = None
    try:
        args = parser.parse_args(*argcs, **kwargs)
    except SystemExit as e:
        print(f'{STDOUT_COLOR_RED}Error: Invalid command-line arguments{STDOUT_COLOR_RESET}', file=sys.stderr)
        raise e

    txt = sys.stdin.buffer.read().decode(encoding='utf-8')
    data = json.loads(txt)
    components = data.get('components', []) if isinstance(data, dict) else []

    lines = [
        '# THIS IS AUTO_GENERATED',
        f'# updated {time_start}',
        '',
    ]

    entries = []
    for index, comp in enumerate(components):
        if not isinstance(comp, dict):
            continue
        license_local = comp.get('license_local')
        license_url = comp.get('license_url')
        if not license_local or not license_url:
            continue
        path = Path(f'{license_local}')
        if not path.is_file():
            raise FileNotFoundError(
                f'license file not found for component {comp.get("id")!r}: {license_local}'
            )
        content = path.read_bytes().decode(encoding='utf-8')
        fn_name = f'_license_{index}'
        lines.append(f'def {fn_name}():')
        lines.append(f'    return {repr(content)}')
        lines.append('')
        entries.append(
            f"    {{'path': {repr(f'{license_local}')}, 'url': {repr(f'{license_url}')}, 'get_payload': {fn_name}}}"
        )

    lines.append(f'{args.varname} = [')
    for i, entry in enumerate(entries):
        comma = ',' if i < len(entries) - 1 else ''
        lines.append(entry + comma)
    lines.append(']')
    lines.append('')

    result = '\n'.join(lines)
    sys.stdout.buffer.write(result.encode(encoding='utf-8'))


OPTIONAL_DEPENDENCIES_MARKER = 'GITGUI-OPTIONAL-DEPENDENCIES'


def _optional_requirement_groups(src_root):
    """Discover per-processor optional requirements in the source tree.

    Returns a list of ``(label, [spec, ...])`` tuples, one per processor
    ``requirements.txt`` that has at least one non-empty, non-comment line.
    ``label`` is the processor directory path relative to ``src_root`` (e.g.
    ``textconv/processors/archive``).
    """
    processors = Path(src_root) / 'textconv' / 'processors'
    groups = []
    if not processors.is_dir():
        return groups
    src_root_path = Path(src_root)
    for req_path in sorted(processors.rglob('requirements.txt')):
        label = str(req_path.parent.relative_to(src_root_path)).replace('\\', '/')
        specs = []
        for raw in req_path.read_text(encoding='utf-8').splitlines():
            line = raw.strip()
            if line and not line.startswith('#'):
                specs.append(line)
        if specs:
            groups.append((label, specs))
    return groups


def _optional_dependencies_block_sh(groups):
    lines = [
        '# Install optional per-processor dependencies (best-effort).',
        '# Each processor\'s requirements are embedded inline; a failure here must not',
        '# fail the whole run: the affected processor reports its import error when used.',
    ]
    # Requirement specs never contain single quotes, so single-quoting is safe.
    for label, specs in groups:
        quoted = ' '.join(f"'{spec}'" for spec in specs)
        lines.append(f'if ! "$pythonexecutable" -m pip install {quoted}; then')
        lines.append(f'    echo "WARNING: optional dependencies for {label} not installed (the corresponding processor will be unavailable)"')
        lines.append('fi')
    return '\n'.join(lines) + '\n'


def _optional_dependencies_block_bat(groups):
    lines = [
        'REM Install optional per-processor dependencies (best-effort).',
        'REM Each processor\'s requirements are embedded inline; a failure here must not',
        'REM fail the whole run: the affected processor reports its import error when used.',
    ]
    # In cmd.exe, double quotes make > < | & ( ) literal. Requirement specs never
    # contain double quotes, %, or !, so double-quoting is safe.
    for label, specs in groups:
        quoted = ' '.join(f'"{spec}"' for spec in specs)
        lines.append(f'"%PYEXE%" -m pip install {quoted}')
        lines.append(f'IF ERRORLEVEL 1 ECHO WARNING: optional dependencies for {label} not installed - the corresponding processor will be unavailable')
    return '\n'.join(lines) + '\n'


def _inject_optional_dependencies(text, args):
    groups = _optional_requirement_groups(args.src_root)
    if args.input.endswith('.bat'):
        block = _optional_dependencies_block_bat(groups)
    else:
        block = _optional_dependencies_block_sh(groups)

    out_lines = []
    replaced = False
    for line in text.splitlines(keepends=True):
        if OPTIONAL_DEPENDENCIES_MARKER in line:
            out_lines.append(block)
            replaced = True
        else:
            out_lines.append(line)
    if not replaced:
        raise ValueError(
            f'Marker {OPTIONAL_DEPENDENCIES_MARKER!r} not found in {args.input}'
        )
    return ''.join(out_lines)


def call_transform_run_script_program(*argcs, **kwargs):
    time_start = datetime.now()
    script_name = 'transform run script'

    parser = argparse.ArgumentParser(
        description="Adapt a root-level run script for the dist/ layout",
        prog='build_templates --program transform-run-script'
    )
    parser.add_argument(
        '--input',
        help='Source run script (root-level)',
        type=str,
        required=True
    )
    parser.add_argument(
        '--output',
        help='Destination run script (dist/)',
        type=str,
        required=True
    )
    parser.add_argument(
        '--src-root',
        help='Source tree root for discovering optional processor requirements',
        type=str,
        default='src'
    )
    args = None
    try:
        args = parser.parse_args(*argcs, **kwargs)
    except SystemExit as e:
        print(f'{STDOUT_COLOR_RED}Error: Invalid command-line arguments{STDOUT_COLOR_RESET}', file=sys.stderr)
        raise e

    src_text = Path(args.input).read_text(encoding='utf-8')
    # .bat scripts use backslash path separators, .sh scripts use forward slashes.
    sep = chr(92) if args.input.endswith('.bat') else '/'

    # 1. strip the dev-only "build the bundle first" block (inclusive of its markers)
    lines = src_text.splitlines(keepends=True)
    kept = []
    inside_block = False
    for line in lines:
        if 'BEGIN BUILD-ONLY' in line:
            inside_block = True
            continue
        if 'END BUILD-ONLY' in line:
            inside_block = False
            continue
        if not inside_block:
            kept.append(line)
    result = ''.join(kept)

    # 2. point at the bundle instead of the dev launcher
    result = result.replace('-m src.launcher', 'gitgui_bundle.py')
    result = result.replace(f'dist{sep}gitgui_bundle.py', 'gitgui_bundle.py')

    # 3. embed the per-processor optional dependencies inline (no separate
    #    optional_dependencies/ folder in dist/)
    result = _inject_optional_dependencies(result, args)

    if args.output.endswith('.bat'):
        # Windows batch files are safest with CRLF line endings.
        result = result.replace('\r\n', '\n').replace('\n', '\r\n')

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(result, encoding='utf-8')

    time_finish = datetime.now()
    print(f'{script_name}: {STDOUT_COLOR_GREEN}finished at {time_finish} (elapsed {time_finish-time_start}){STDOUT_COLOR_RESET}')


run_programs = {
    'build': call_build_program,
    'bundle-file-into-py': call_bundle_program,
    'bundle-json-into-py': call_bundle_json_program,
    'bundle-license-files-into-py': call_bundle_license_files_program,
    'transform-run-script': call_transform_run_script_program,
}



def main():
    try:
        parser = argparse.ArgumentParser(
            description="Universal caller of mdmtoolsap-py utilities"
        )
        parser.add_argument(
            #'-1',
            '--program',
            choices=dict.keys(run_programs),
            type=str,
            required=True
        )
        args = None
        args_rest = None
        try:
            args, args_rest = parser.parse_known_args()
        except SystemExit as e:
            print(f'{STDOUT_COLOR_RED}Error: Invalid command-line arguments{STDOUT_COLOR_RESET}',file=sys.stderr)
            raise e
        if args.program:
            program = f'{args.program}'
            if program in run_programs:
                run_programs[program](args_rest)
            else:
                raise AttributeError(f'program to run not recognized: {args.program}')
        else:
            print('program to run not specified')
            raise AttributeError('program to run not specified')
    except Exception as e:
        # the program is designed to be user-friendly
        # that's why we reformat error messages a little bit
        # stack trace is still printed (I even made it longer to 20 steps!)
        # but the error message itself is separated and printed as the last message again

        # for example, I don't write "print('File Not Found!');exit(1);", I just write "raise FileNotFoundErro()"
        print('',file=sys.stderr)
        print('Stack trace:',file=sys.stderr)
        print('',file=sys.stderr)
        traceback.print_exception(e,limit=20)
        print('',file=sys.stderr)
        print('',file=sys.stderr)
        print('',file=sys.stderr)
        print('Error:',file=sys.stderr)
        print('',file=sys.stderr)
        print(f'{STDOUT_COLOR_RED}{e}{STDOUT_COLOR_RESET}',file=sys.stderr)
        print('',file=sys.stderr)
        exit(1)


if __name__ == '__main__':
    main()
