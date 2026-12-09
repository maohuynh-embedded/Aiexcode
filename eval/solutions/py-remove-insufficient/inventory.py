"""Simple stock inventory."""


class Inventory:
    def __init__(self):
        self.items = {}  # name -> {"qty": int, "price": float}

    def add(self, name, qty, price):
        if qty <= 0:
            raise ValueError("qty must be positive")
        item = self.items.setdefault(name, {"qty": 0, "price": price})
        item["qty"] += qty
        item["price"] = price

    def remove(self, name, qty):
        item = self.items.get(name)
        if item is None or item["qty"] < qty:
            raise ValueError("not enough stock")
        item["qty"] -= qty

    def total_value(self):
        return sum(i["qty"] * i["price"] for i in self.items.values())

    def average_price(self):
        return sum(i["price"] for i in self.items.values()) / len(self.items)
