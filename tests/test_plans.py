"""Focused tests for training plan persistence."""

import asyncio
from copy import deepcopy
import importlib.util
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[1]
PACKAGE = "custom_components.home_assisted_gym"


class FakeStore:
    """In-memory stand-in for Home Assistant's Store."""

    data = None
    fail_save = False

    def __init__(self, _hass, _version, _key):
        pass

    async def async_load(self):
        return deepcopy(self.data)

    async def async_save(self, data):
        await asyncio.sleep(0)
        if self.fail_save:
            raise OSError("Storage unavailable")
        type(self).data = deepcopy(data)


def load_plans_module():
    """Load the storage module with minimal Home Assistant stand-ins."""
    package = types.ModuleType(PACKAGE)
    package.__path__ = [str(ROOT / "custom_components/home_assisted_gym")]
    homeassistant = types.ModuleType("homeassistant")
    core = types.ModuleType("homeassistant.core")
    core.HomeAssistant = object
    helpers = types.ModuleType("homeassistant.helpers")
    storage = types.ModuleType("homeassistant.helpers.storage")
    storage.Store = FakeStore
    modules = {
        PACKAGE: package,
        "homeassistant": homeassistant,
        "homeassistant.core": core,
        "homeassistant.helpers": helpers,
        "homeassistant.helpers.storage": storage,
    }
    with patch.dict(sys.modules, modules):
        spec = importlib.util.spec_from_file_location(
            f"{PACKAGE}.plans", ROOT / "custom_components/home_assisted_gym/plans.py"
        )
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
    return module


plans = load_plans_module()


def plan(title="Kraft"):
    return {
        "title": title,
        "description": " Ganzkörper ",
        "exercises": [{"name": " Kniebeugen ", "sets": 3, "reps": 10}],
    }


class PlanStoreTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        FakeStore.data = None
        FakeStore.fail_save = False
        self.store = plans.PlanStore(None)

    async def test_create_edit_delete_and_reload(self):
        created = await self.store.save_plan(plan())
        self.assertEqual(created["description"], "Ganzkörper")
        self.assertEqual(created["exercises"][0]["name"], "Kniebeugen")
        reloaded = plans.PlanStore(None)
        self.assertEqual(await reloaded.list_plans(), [created])
        updated = await reloaded.save_plan(plan("Ausdauer"), created["id"])
        self.assertEqual(updated["id"], created["id"])
        self.assertEqual((await reloaded.list_plans())[0]["title"], "Ausdauer")
        await reloaded.delete_plan(created["id"])
        self.assertEqual(await plans.PlanStore(None).list_plans(), [])

    async def test_reject_invalid_values_and_unknown_ids(self):
        for invalid in ("", " " * 3, "x" * 121):
            with self.subTest(title=invalid), self.assertRaises(plans.InvalidPlan):
                await self.store.save_plan(plan(invalid))
        for invalid in (0, -1, 1001, 1.5, True, "3"):
            invalid_plan = plan()
            invalid_plan["exercises"][0]["sets"] = invalid
            with self.subTest(sets=invalid), self.assertRaises(plans.InvalidPlan):
                await self.store.save_plan(invalid_plan)
        with self.assertRaises(KeyError):
            await self.store.save_plan(plan(), "missing")
        with self.assertRaises(KeyError):
            await self.store.delete_plan("missing")
        self.assertEqual(await self.store.list_plans(), [])

    async def test_concurrent_updates_and_storage_failure(self):
        created = await asyncio.gather(
            self.store.save_plan(plan("Erster")), self.store.save_plan(plan("Zweiter"))
        )
        self.assertEqual(len(await self.store.list_plans()), 2)
        self.assertEqual(len({item["id"] for item in created}), 2)
        FakeStore.fail_save = True
        with self.assertRaises(OSError):
            await self.store.delete_plan(created[0]["id"])
        self.assertEqual(len(await self.store.list_plans()), 2)
        self.assertEqual(len((await FakeStore(None, None, None).async_load())["plans"]), 2)

    async def test_returned_snapshots_cannot_mutate_stored_plans(self):
        created = await self.store.save_plan(plan())
        created["exercises"][0]["name"] = "Changed"
        snapshot = await self.store.list_plans()
        snapshot.clear()
        self.assertEqual((await self.store.list_plans())[0]["exercises"][0]["name"], "Kniebeugen")


if __name__ == "__main__":
    unittest.main()
