"""Checking a password or opening a photo takes 60 to 100 MB for a moment.

Doing one such thing at a time keeps a burst of visitors from using up a small server's memory.
Each takes well under a second, so waiting in line is barely noticeable.
"""

from threading import Lock

heavy_work = Lock()
