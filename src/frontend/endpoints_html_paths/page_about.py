"""About page renderer."""

import html

from .template.make_html import make_html
from .common import (
    check_query_string_flag,
    make_default_assets_list,
    render_block_html_page_navigatation_block,
)
from .page_component_licenses import render_component_licenses_html


def render_page_about(net_request_handler, event_data: dict, app_data: dict):
    """Render the about page."""
    WebResponse = app_data.get('iface').get('WebResponse')
    version = app_data.get("credentials:version")
    version = f'{version}'.strip()
    year = app_data.get("credentials:year")
    myname = app_data.get("credentials:name")
    software_licenses = app_data.get('software_licenses', {})

    title = f'git ui - about'
    page_h1 = f'About'

    page_body = make_html(
        title = title,
        header_block = render_block_html_page_navigatation_block(pagename='About', config=app_data),
        footer_block = f'@AP 2026-{html.escape(year)}',
        h1 = page_h1,
        assets = [] + \
            make_default_assets_list(app_data) + \
            [
            ],
        body_css_classes= ['gitgui','gitgui-page-about','gitui-embed' if check_query_string_flag(net_request_handler,'embed') else '',],
        banners = [
            # render_block_banner_config_git_directory(app_data),
        ],
        sections = [
            f'''
<div class="container">
    <div>
        <p>{html.escape(myname)}</p>
    </div>
    <div>
        <p>Version: <span class="version-string">{html.escape(version)}</span></p>
    </div>
    <div>
        <p>@ 2026-{html.escape(year)}</p>
    </div>
</div>
''',
            f'<div class="container">{render_component_licenses_html(software_licenses)}</div>',
        ],
    )

    return WebResponse(
        status_code = 200,
        content_type = 'text/html',
        body = page_body,
        headers = [],
    )
