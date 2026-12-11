from zoneinfo import ZoneInfo

BANGKOK = ZoneInfo("Asia/Bangkok")


def format_bangkok(value) -> str:
    if value is None:
        return ""
    return value.astimezone(BANGKOK).strftime("%a %d %b %Y, %H:%M")
