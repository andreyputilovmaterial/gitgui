
"""Request security assessment.

A single place for the checks that decide whether a network request is allowed
to continue. Endpoint handlers that touch the real filesystem (or other
sensitive resources) call :func:`assess_request_security` before doing any
work, so security measures live in one module and are easy to extend and
maintain.

The current checks are deliberately basic (local-only): the client must be on a
loopback address and the server must be bound to localhost. This is the
infrastructure, not the whole policy -- add further checks here as they become
necessary.
"""

import ipaddress
from dataclasses import dataclass


# Hosts the server is allowed to be bound to. The app config sets ``http_host``
# to ``'localhost'`` in ``main_gitgui_program.py``; the loopback IPs are
# accepted for robustness and to spell out what "localhost" means here.
_ALLOWED_SERVER_HOSTS = {'localhost', '127.0.0.1', '::1'}


@dataclass
class SecurityAssessment:
    """Result of a security assessment.

    ``allowed`` is True when the request may continue. When False, ``reason``
    is a human-readable explanation suitable for the caller to surface.
    """
    allowed: bool
    reason: str = ''


def _client_address(net_request_handler):
    client_address = getattr(net_request_handler, 'client_address', None)
    if isinstance(client_address, (tuple, list)) and len(client_address) >= 1:
        return client_address[0]
    return None


def _is_loopback_client(net_request_handler) -> bool:
    ip = _client_address(net_request_handler)
    if ip is None:
        return False
    try:
        return ipaddress.ip_address(ip).is_loopback
    except ValueError:
        return False


def assess_request_security(net_request_handler, requested_path, app_data) -> SecurityAssessment:
    """Return whether the request is allowed to continue.

    Args:
        net_request_handler: the HTTP request handler (provides
            ``client_address``, ``headers``, ``command``, ``path``).
        requested_path: the path the request asked for. Not used by the
            current checks; kept in the signature so future path-based checks
            (e.g. path traversal / allowed roots) can read it here.
        app_data: the app config dict passed to every endpoint handler.

    Returns:
        A :class:`SecurityAssessment`.
    """
    if not _is_loopback_client(net_request_handler):
        return SecurityAssessment(
            allowed=False,
            reason='request must originate from a loopback address',
        )

    server_host = app_data.get('http_host') if isinstance(app_data, dict) else None
    if server_host not in _ALLOWED_SERVER_HOSTS:
        return SecurityAssessment(
            allowed=False,
            reason=f'server is not bound to localhost (http_host={server_host!r})',
        )

    return SecurityAssessment(allowed=True)
