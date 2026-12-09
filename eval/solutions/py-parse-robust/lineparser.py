"""Parses inventory CSV lines: name,qty,price"""


def parse_line(line):
    s = line.strip()
    if not s or s.startswith("#"):
        return None
    name, qty, price = [p.strip() for p in s.split(",")]
    return name, int(qty), float(price)
