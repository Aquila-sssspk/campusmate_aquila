"""
Use PyMySQL as a drop-in replacement for mysqlclient.

PyMySQL is pure Python, so it installs cleanly on Windows/macOS/Linux
without a C compiler or MySQL client headers.
"""
try:
    import pymysql

    pymysql.install_as_MySQLdb()
except ImportError:  # pragma: no cover - only when PyMySQL is not installed
    pass
