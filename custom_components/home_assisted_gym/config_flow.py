"""Config flow for Home Assisted Gym."""

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult

from .const import DOMAIN


class HomeAssistedGymConfigFlow(
    ConfigFlow,
    domain=DOMAIN,
):
    """Handle a config flow for Home Assisted Gym."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Create the integration entry."""
        await self.async_set_unique_id(DOMAIN)
        self._abort_if_unique_id_configured()

        if user_input is not None:
            return self.async_create_entry(title="Home Assisted Gym", data={})

        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema({}),
        )
