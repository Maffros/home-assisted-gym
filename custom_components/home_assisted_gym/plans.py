"""Persistent training plans."""

import asyncio
from copy import deepcopy
from typing import Any
from uuid import uuid4

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DOMAIN

STORAGE_VERSION = 1
STORAGE_KEY = f"{DOMAIN}.plans"


class InvalidPlan(ValueError):
    """A plan contains invalid data."""


def _text(value: Any, label: str, maximum: int, *, required: bool = True) -> str:
    if not isinstance(value, str):
        raise InvalidPlan(f"{label} muss ein Text sein.")
    value = value.strip()
    if (required and not value) or len(value) > maximum:
        if required:
            raise InvalidPlan(f"{label} muss zwischen 1 und {maximum} Zeichen haben.")
        raise InvalidPlan(f"{label} darf höchstens {maximum} Zeichen haben.")
    return value


def validate_plan(plan: Any) -> dict[str, Any]:
    """Validate and normalize a client-supplied plan."""
    if not isinstance(plan, dict) or set(plan) != {"title", "description", "exercises"}:
        raise InvalidPlan("Der Trainingsplan hat ein ungültiges Format.")
    exercises = plan["exercises"]
    if not isinstance(exercises, list) or len(exercises) > 100:
        raise InvalidPlan("Ein Plan darf höchstens 100 Übungen enthalten.")
    validated = []
    for exercise in exercises:
        if not isinstance(exercise, dict) or set(exercise) != {"name", "sets", "reps"}:
            raise InvalidPlan("Eine Übung hat ein ungültiges Format.")
        values = {}
        for key, label in (("sets", "Sätze"), ("reps", "Wiederholungen")):
            value = exercise[key]
            if type(value) is not int or not 1 <= value <= 1000:
                raise InvalidPlan(f"{label} müssen ganze Zahlen zwischen 1 und 1000 sein.")
            values[key] = value
        validated.append(
            {"name": _text(exercise["name"], "Übungsname", 120), **values}
        )
    return {
        "title": _text(plan["title"], "Titel", 120),
        "description": _text(plan["description"], "Beschreibung", 2000, required=False),
        "exercises": validated,
    }


class PlanStore:
    """Serialize plan updates and persist them before acknowledging success."""

    def __init__(self, hass: HomeAssistant) -> None:
        """Create a plan store."""
        self._store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self._lock = asyncio.Lock()
        self._plans: list[dict[str, Any]] | None = None

    async def _load(self) -> list[dict[str, Any]]:
        if self._plans is None:
            data = await self._store.async_load()
            if data is None:
                self._plans = []
            elif isinstance(data, dict) and isinstance(data.get("plans"), list):
                self._plans = data["plans"]
            else:
                raise ValueError("Invalid training plan storage")
        return self._plans

    async def list_plans(self) -> list[dict[str, Any]]:
        """Return a snapshot of all plans."""
        async with self._lock:
            return deepcopy(await self._load())

    async def save_plan(self, data: Any, plan_id: str | None = None) -> dict[str, Any]:
        """Create or replace a plan."""
        validated = validate_plan(data)
        async with self._lock:
            plans = list(await self._load())
            if plan_id is None:
                plan = {"id": uuid4().hex, **validated}
                plans.append(plan)
            else:
                index = next(
                    (i for i, item in enumerate(plans) if item["id"] == plan_id), None
                )
                if index is None:
                    raise KeyError(plan_id)
                plan = {"id": plan_id, **validated}
                plans[index] = plan
            await self._store.async_save({"plans": plans})
            self._plans = plans
            return deepcopy(plan)

    async def delete_plan(self, plan_id: str) -> None:
        """Delete a plan if it exists."""
        async with self._lock:
            plans = await self._load()
            remaining = [plan for plan in plans if plan["id"] != plan_id]
            if len(remaining) == len(plans):
                raise KeyError(plan_id)
            await self._store.async_save({"plans": remaining})
            self._plans = remaining
