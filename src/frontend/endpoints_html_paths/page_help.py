"""Help page renderer."""

import html
import random

from .template.make_html import make_html
from .common import (
    check_query_string_flag,
    make_default_assets_list,
    render_block_html_page_navigatation_block,
)


def render_page_help(net_request_handler, event_data: dict, app_data: dict):
    """Render the help page."""
    WebResponse = app_data.get('iface').get('WebResponse')
    version = app_data.get("credentials:version")
    version = f'{version}'.strip()
    year = app_data.get("credentials:year")
    myname = app_data.get("credentials:name")

    title = f'git ui - help'
    page_h1 = f'Help'

    block_main_section = f'''
<div class="container">
<div>
<div id="id_help_placeholder_7256347265" class="helppage-fetch-content gitgui-fetched-content">Loading, please wait...</div>
''' + '''
<script>
(async function() {
try {
    async function embedStyles(document) {
        const txt = '.helppage-fetch-content { /* margin: 56px 0 56px; */ }';
        const style = document.createElement('style');
        style.textContent = txt;
        const target = document.head || document;
        target.append(style);
    }
    async function fetchHelpPage() {
        const response = await fetch('/config');
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        const config = await response.json();
        return config.help_pages;
    };
    const promisePageReady = new Promise((resolve,reject) => {
        document.addEventListener("DOMContentLoaded", () => {
            try{
                resolve(document);
            } catch(e) {
                reject(e);
            }
        });
    });
    const promiseTargetReady = new Promise((resolve,reject) => {
        promisePageReady.then(
            document => {
                try{
                    const targetEl = document.querySelector('#id_help_placeholder_7256347265');
                    if(!!targetEl)
                        resolve(targetEl);
                    else
                        reject('Fetching page contents: placeholder id not found');
                } catch(e) {
                    reject(e);
                }
            },
            e => reject(e),
        );
    });
    promisePageReady.then(embedStyles);
    const help_text_md = await fetchHelpPage();
    const helpFormatted = DOMPurify.sanitize(marked.parse(help_text_md));
    const targetEl = await promiseTargetReady;
    targetEl.innerHTML = helpFormatted;
} catch(e) {
    console.error(e);
    const targetEl = document.querySelector('#id_help_placeholder_7256347265');
    targetEl.innerHTML = '<div class="error"></div>';
    targetEl.querySelector('.error').textContent = `${e}`;
}
})();
</script>
''' + f'''
</div>
</div>
'''
    def id_char():
        chardict = 'abcdefghigklmnopqrstuvwxwz_0123456789'
        return random.choice(chardict)
    id = 'id_help_placeholder_ran_'+''.join([id_char() for _ in range(0,10)])
    block_main_section = block_main_section.replace('id_help_placeholder_7256347265',id)

    page_body = make_html(
        title = title,
        header_block = render_block_html_page_navigatation_block(pagename='Help', config=app_data),
        footer_block = f'@AP 2026-{html.escape(year)}',
        h1 = page_h1,
        assets = [] + \
            make_default_assets_list(app_data) + \
            [
        ('js-link',('/assets/vendorlibs/marked.js',),),
        ('js-link',('/assets/vendorlibs/dompurify.js',),),
            ],
        body_css_classes= ['gitgui','gitgui-page-help','gitui-embed' if check_query_string_flag(net_request_handler,'embed') else '',],
        banners = [
            # render_block_banner_config_git_directory(app_data),
        ],
        sections = [
            block_main_section,
        ],
    )

    return WebResponse(
        status_code = 200,
        content_type = 'text/html',
        body = page_body,
        headers = [],
    )
