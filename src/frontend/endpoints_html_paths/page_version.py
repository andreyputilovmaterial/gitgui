"""Version page renderer."""

import html

from .template.make_html import make_html
from .common import (
    check_query_string_flag,
    make_default_assets_list,
    render_block_html_page_navigatation_block,
)


def render_page_version(net_request_handler, event_data: dict, app_data: dict):
    """Render the version page."""
    WebResponse = app_data.get('iface').get('WebResponse')
    version = app_data.get("credentials:version")
    version = f'{version}'.strip()
    year = app_data.get("credentials:year")

    title = f'git ui - version'
    page_h1 = f'Version'

    page_body = make_html(
        title = title,
        header_block = render_block_html_page_navigatation_block(pagename='Version', config=app_data),
        footer_block = f'@AP 2026-{html.escape(year)}',
        h1 = page_h1,
        assets = [] + \
            make_default_assets_list(app_data) + \
            [
            ],
        body_css_classes= ['gitgui','gitgui-page-version','gitui-embed' if check_query_string_flag(net_request_handler,'embed') else '',],
        banners = [
            # render_block_banner_config_git_directory(app_data),
        ],
        sections = [f'<div class="container"><span>Version: <span class="version-string">{html.escape(version)}</span></span></div>'],
    )

    return WebResponse(
        status_code = 200,
        content_type = 'text/html',
        body = page_body,
        headers = [],
    )
