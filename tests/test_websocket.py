"""Tests for Home Assistant WebSocket command schemas and responses."""

import importlib.util
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch

try:
    import probatio
except ImportError:
    probatio = None

from test_plans import FakeStore, load_plans_module


ROOT = Path(__file__).resolve().parents[1]
PACKAGE = "custom_components.home_assisted_gym"


def load_websocket_module():
    """Load real command code with Home Assistant's schema convention."""
    plan_module = load_plans_module()
    package = types.ModuleType(PACKAGE)
    package.__path__ = [str(ROOT / "custom_components/home_assisted_gym")]
    core = types.ModuleType("homeassistant.core")
    core.HomeAssistant = object
    websocket_api = types.ModuleType("homeassistant.components.websocket_api")
    websocket_api.ActiveConnection = object
    websocket_api.async_response = lambda function: function

    def websocket_command(schema):
        def decorate(function):
            function.schema = probatio.Schema(
                {probatio.Required("id"): int}
            ).extend(schema)
            return function
        return decorate

    websocket_api.websocket_command = websocket_command
    components = types.ModuleType("homeassistant.components")
    components.websocket_api = websocket_api
    modules = {
        PACKAGE: package,
        f"{PACKAGE}.plans": plan_module,
        "homeassistant": types.ModuleType("homeassistant"),
        "homeassistant.core": core,
        "homeassistant.components": components,
        "homeassistant.components.websocket_api": websocket_api,
    }
    with patch.dict(sys.modules, modules):
        spec = importlib.util.spec_from_file_location(
            f"{PACKAGE}.websocket",
            ROOT / "custom_components/home_assisted_gym/websocket.py",
        )
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
    return module, plan_module


class Connection:
    def __init__(self):
        self.response = None

    def send_result(self, message_id, result=None):
        self.response = ("result", message_id, result)

    def send_error(self, message_id, code, message):
        self.response = ("error", message_id, code, message)


@unittest.skipIf(probatio is None, "Home Assistant's probatio dependency is unavailable")
class WebSocketTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        FakeStore.data = None
        FakeStore.fail_save = False
        self.websocket, plans = load_websocket_module()
        self.hass = types.SimpleNamespace(data={"home_assisted_gym": plans.PlanStore(None)})
        self.connection = Connection()

    async def test_schema_save_list_delete(self):
        save = self.websocket.save_plan.schema({
            "id": 1,
            "type": "home_assisted_gym/plans/save",
            "plan": {"title": "Kraft", "description": "", "exercises": []},
        })
        await self.websocket.save_plan(self.hass, self.connection, save)
        plan = self.connection.response[2]
        self.assertEqual(plan["title"], "Kraft")
        list_msg = self.websocket.list_plans.schema({
            "id": 2, "type": "home_assisted_gym/plans/list"
        })
        await self.websocket.list_plans(self.hass, self.connection, list_msg)
        self.assertEqual(self.connection.response, ("result", 2, [plan]))
        delete = self.websocket.delete_plan.schema({
            "id": 3, "type": "home_assisted_gym/plans/delete", "plan_id": plan["id"]
        })
        await self.websocket.delete_plan(self.hass, self.connection, delete)
        self.assertEqual(self.connection.response, ("result", 3, None))

    async def test_invalid_and_missing_plans_return_errors(self):
        msg = self.websocket.save_plan.schema({
            "id": 1, "type": "home_assisted_gym/plans/save",
            "plan": {"title": "", "description": "", "exercises": []},
        })
        await self.websocket.save_plan(self.hass, self.connection, msg)
        self.assertEqual(self.connection.response[:3], ("error", 1, "invalid_plan"))
        msg = self.websocket.delete_plan.schema({
            "id": 2, "type": "home_assisted_gym/plans/delete", "plan_id": "missing"
        })
        await self.websocket.delete_plan(self.hass, self.connection, msg)
        self.assertEqual(self.connection.response[:3], ("error", 2, "not_found"))
