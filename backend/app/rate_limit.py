"""Shared slowapi Limiter instance.

Lives in its own module so both main.py (registers it on the app) and
routers/ask.py (applies it as a decorator) can import the same instance
without a circular import.
"""

from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)
