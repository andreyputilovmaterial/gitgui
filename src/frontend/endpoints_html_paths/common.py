"""Common HTML helpers shared by the page renderers.

Holds the small block renderers (banner, header navigation, page header
block) and page-level utilities (query-string flags, default head assets)
used by every ``page_*.py`` renderer.
"""

import html  # for escaping
from urllib.parse import urlparse, parse_qs  # to detect ?embed=1
import re  # to detect ?embed=1 flag

from .app_icon import make_icon


def render_block_banner_config_git_directory(config: dict) -> str:
    """Return the HTML banner showing the working-tree and git-directory paths."""
    return f'''
<div class="banner-global-folder-props">
    <p class="mdmreport-prop-row">Working tree: <code>{html.escape(""+config.get("working_tree"))}</code></p>
    <p class="mdmreport-prop-row">Git directory: <code>{html.escape(""+config.get("git_directory"))}</code></p>
</div>
'''


def render_block_header_nav() -> str:
    """Return the HTML top navigation block."""
    return '''
<div class="gitgui-html-page-navigation">
    <ul>
        <li navigation-role="home"><a href="/" target="_blank">Home</a></li>
        <li navigation-role="about"><a href="/about" target="_blank">About</a></li>
        <li navigation-role="version"><a href="/version" target="_blank">Version</a></li>
        <li navigation-role="help"><a href="/help" target="_blank">Help</a></li>
        <!--<li navigation-role="help"><a href="/testpage" target="_blank">Test page</a></li>-->
    </ul>
</div>
'''


def render_block_html_page_navigatation_block(pagename: str, config: dict) -> str:
    """Return the HTML page header block (page name, nav, folder banner)."""
    banner_gitguiapp_folders_config = render_block_banner_config_git_directory(config)
    nav = render_block_header_nav()
    return f'''
<div class="gitgui-html-page-header-outer">
    <div class="gitgui-html-page-header">
        <div class="gitgui-html-pagename">{html.escape(pagename)}</div>
        {nav}
    </div>
    {banner_gitguiapp_folders_config}
</div>
'''


def check_query_string_flag(net_request_handler, param_name: str) -> bool:
    """Return the boolean value of a query-string flag on the request path."""
    parsed = urlparse(net_request_handler.path)
    params = parse_qs(parsed.query)
    flag = params.get(param_name, ["0"])[0]
    flag = flag.strip()
    if re.match(r'^\s*\d+\s*$',flag):
        return not not int(flag)
    elif re.match(r'^\s*(?:yes|true)\s*$',flag,flags=re.I):
        return True
    elif re.match(r'^\s*(?:no|false)\s*$',flag,flags=re.I):
        return False
    else:
        return not not flag


def make_default_assets_list(config: dict) -> list:
    """Return the default list of head assets (meta, css-links, icon)."""
    return [
        ('icon',(make_icon(),),),
        ('meta',('git-gui:datetime-process-started',config.get("time_start"),)),
        ('meta',('git-gui:script-name',config.get("script_name"),)),
        ('meta',('git-gui:script-version',config.get("credentials:version"),)),
        ('meta',('git-gui:working-tree',config.get("working_tree"),)),
        ('meta',('git-gui:git-directory',config.get("git_directory"),)),
        ('meta',('app:author',config.get("credentials:name"),)),
        ('meta',('app:version',config.get("credentials:version"),)),
        ('meta',('keywords','git gui',)),
        ('css-link',('/assets/vendorlibs/fonts/ibm-plex-sans/css/ibm-plex-sans-all.css',),),
        ('css-link',('/assets/vendorlibs/fonts/ibm-plex-mono/css/ibm-plex-mono-all.css',),),
        ('css-link',('/assets/vendorlibs/fonts/remixicon/remixicon.css',),),
        ('css-link',('/assets/project-specific.css',),),
    ]
