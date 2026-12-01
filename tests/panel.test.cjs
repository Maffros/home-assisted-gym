const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

global.HTMLElement = class {
  attachShadow() {
    this.shadowRoot = {
      innerHTML: "",
      addEventListener() {},
      querySelector() { return null; },
    };
  }
};
global.customElements = {
  define(_name, component) {
    global.Panel = component;
  },
};
global.window = { confirm: () => true };
require(path.resolve(__dirname, "../custom_components/home_assisted_gym/static/home-assisted-gym.js"));

const click = (action, id) => ({
  target: { closest: () => ({ dataset: { action, id } }) },
});

test("loading uses Home Assistant WebSocket and escapes plan content", async () => {
  const panel = new Panel();
  panel._hass = {
    callWS: async (message) => {
      assert.equal(message.type, "home_assisted_gym/plans/list");
      return [{ id: "1", title: "<img>", description: "", exercises: [] }];
    },
  };
  await panel.loadPlans();
  assert.match(panel.shadowRoot.innerHTML, /&lt;img&gt;/);
  assert.doesNotMatch(panel.shadowRoot.innerHTML, /<img>/);
});

test("failed deletion leaves the plan visible and reports the error", async () => {
  const panel = new Panel();
  panel.loaded = true;
  panel.loading = false;
  panel.plans = [{ id: "1", title: "Kraft", description: "", exercises: [] }];
  panel._hass = { callWS: async () => { throw new Error("Verbindung unterbrochen"); } };
  await panel.onClick(click("delete", "1"));
  assert.equal(panel.plans.length, 1);
  assert.match(panel.shadowRoot.innerHTML, /Verbindung unterbrochen/);
});

test("saving preserves the editor on failure and sends numeric exercises", async () => {
  const panel = new Panel();
  panel.loaded = true;
  panel.editor = {
    id: "existing",
    title: "Kraft",
    description: "",
    exercises: [{ name: "Kniebeuge", sets: "3", reps: "10" }],
  };
  panel.captureEditor = () => {};
  panel._hass = {
    callWS: async (message) => {
      assert.equal(message.plan_id, "existing");
      assert.deepEqual(message.plan.exercises, [{ name: "Kniebeuge", sets: 3, reps: 10 }]);
      throw new Error("Speicherfehler");
    },
  };
  await panel.onSubmit({ preventDefault() {} });
  assert.equal(panel.editor.title, "Kraft");
  assert.match(panel.shadowRoot.innerHTML, /Speicherfehler/);
});
