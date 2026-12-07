"""Home page renderer."""

import html

from .template.make_html import make_html
from .common import (
    check_query_string_flag,
    make_default_assets_list,
    render_block_html_page_navigatation_block,
)


def render_page_home(net_request_handler, event_data: dict, app_data: dict):
    """Render the home page."""
    WebResponse = app_data.get('iface').get('WebResponse')
    year = app_data.get("credentials:year")

    # make_html escapes title/h1 itself, so pass the raw values here.
    title = f'git - {app_data.get("working_tree")}'
    page_h1 = f'Track history with git - {app_data.get("working_tree")}'

    page_body = make_html(
        title = title,
        header_block = render_block_html_page_navigatation_block(pagename='git-gui app', config=app_data),
        footer_block = f'@AP 2026-{html.escape(year)}',
        h1 = page_h1,
        assets = [] + \
            make_default_assets_list(app_data) + \
            [
                ('tag-any',('script',{'type':'importmap'},'{ "imports": { "vue": "./assets/vendorlibs/vue.js", "vue-router": "./assets/vendorlibs/vue-router.js" } }',),),
                # ('js-link',('/assets/vendorlibs/vue.js',),),
                ('js-link-module',('/assets/app.js',),),
            ],
        body_css_classes= ['gitgui','gitgui-page-home','gitui-embed' if check_query_string_flag(net_request_handler,'embed') else '','gitgui-page-header-narrow',],
        banners = [
            # render_block_banner_config_git_directory(app_data),
        ],
        sections = ['<div class="container"><div id="gitui_app"></div></div>'],
    )

    return WebResponse(
        status_code = 200,
        content_type = 'text/html',
        body = page_body,
        headers = [],
    )
