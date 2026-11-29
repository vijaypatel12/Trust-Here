"""Smart Offer Trust Score module.

Kept import-light on purpose: importing this package must not pull in the route
blueprint or the ORM models, so the weights config can be imported from anywhere
without triggering a circular import.
"""
