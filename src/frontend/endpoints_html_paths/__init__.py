"""HTML page renderers for the git-gui web endpoints.

Each ``render_page_*`` builds one full HTML page via
:func:`~.template.make_html.make_html` and returns a ``WebResponse``.
"""

from .page_home import render_page_home
from .page_version import render_page_version
from .page_about import render_page_about
from .page_component_licenses import render_page_component_licenses
from .page_help import render_page_help
from .page_test import render_page_test
