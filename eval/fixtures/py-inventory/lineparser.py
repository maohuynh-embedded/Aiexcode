"""Parses inventory CSV lines: name,qty,price"""


def parse_line(line):
    name, qty, price = line.split(",")
    return name, int(qty), float(price)
