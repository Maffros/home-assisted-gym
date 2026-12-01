"""WebSocket commands for training plans."""

from typing import Any

import probatio

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from .const import DOMAIN
from .plans import InvalidPlan, PlanStore


def async_register_commands(hass: HomeAssistant) -> None:
    """Register training plan commands."""
    hass.data[DOMAIN] = PlanStore(hass)
    for command in (list_plans, save_plan, delete_plan):
        websocket_api.async_register_command(hass, command)


@websocket_api.websocket_command({"type": f"{DOMAIN}/plans/list"})
@websocket_api.async_response
async def list_plans(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """List training plans."""
    connection.send_result(msg["id"], await hass.data[DOMAIN].list_plans())


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/plans/save",
        probatio.Required("plan"): dict,
        probatio.Optional("plan_id"): str,
    }
)
@websocket_api.async_response
async def save_plan(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Create or update a training plan."""
    try:
        plan = await hass.data[DOMAIN].save_plan(msg["plan"], msg.get("plan_id"))
    except InvalidPlan as err:
        connection.send_error(msg["id"], "invalid_plan", str(err))
    except KeyError:
        connection.send_error(msg["id"], "not_found", "Der Trainingsplan wurde nicht gefunden.")
    else:
        connection.send_result(msg["id"], plan)


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/plans/delete",
        probatio.Required("plan_id"): str,
    }
)
@websocket_api.async_response
async def delete_plan(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Delete a training plan."""
    try:
        await hass.data[DOMAIN].delete_plan(msg["plan_id"])
    except KeyError:
        connection.send_error(msg["id"], "not_found", "Der Trainingsplan wurde nicht gefunden.")
    else:
        connection.send_result(msg["id"])
