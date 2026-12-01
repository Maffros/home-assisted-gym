const DOMAIN = "home_assisted_gym";

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

class HomeAssistedGymPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.plans = [];
    this.loading = true;
    this.busy = false;
    this.error = "";
    this.editor = null;
    this.loaded = false;
    this.attempted = false;
    this.shadowRoot.addEventListener("click", (event) => this.onClick(event));
    this.shadowRoot.addEventListener("submit", (event) => this.onSubmit(event));
  }

  connectedCallback() {
    this.render();
    this.loadPlans();
  }

  set hass(hass) {
    this._hass = hass;
    if (this.isConnected && !this.attempted) this.loadPlans();
  }

  set narrow(value) {
    if (this._narrow !== value) {
      this._narrow = value;
      this.renderHeader();
    }
  }

  async loadPlans() {
    if (!this._hass || this.loaded) return;
    this.attempted = true;
    this.loaded = true;
    this.loading = true;
    this.error = "";
    this.render();
    try {
      this.plans = await this._hass.callWS({ type: `${DOMAIN}/plans/list` });
    } catch (error) {
      this.error = `Trainingspläne konnten nicht geladen werden: ${this.errorMessage(error)}`;
      this.loaded = false;
    } finally {
      this.loading = false;
      this.render();
    }
  }

  errorMessage(error) {
    return error?.message || "Bitte überprüfe die Verbindung und versuche es erneut.";
  }

  captureEditor() {
    const form = this.shadowRoot.querySelector("form");
    if (!form || !this.editor) return;
    this.editor.title = form.elements.title.value;
    this.editor.description = form.elements.description.value;
    this.editor.exercises = [...form.querySelectorAll(".exercise")].map((row) => ({
      name: row.querySelector('[name="exercise_name"]').value,
      sets: row.querySelector('[name="sets"]').value,
      reps: row.querySelector('[name="reps"]').value,
    }));
  }

  async onClick(event) {
    const button = event.target.closest("button[data-action]");
    if (!button || this.busy) return;
    const action = button.dataset.action;
    if (action === "menu") {
      this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true }));
      return;
    }
    if (action === "retry") {
      this.loadPlans();
      return;
    }
    this.error = "";
    if (action === "new") {
      this.editor = { title: "", description: "", exercises: [] };
    } else if (action === "edit") {
      const plan = this.plans.find((item) => item.id === button.dataset.id);
      if (!plan) return;
      this.editor = {
        id: plan.id,
        title: plan.title,
        description: plan.description,
        exercises: plan.exercises.map((exercise) => ({ ...exercise })),
      };
    } else if (action === "cancel") {
      this.editor = null;
    } else if (action === "add-exercise") {
      this.captureEditor();
      this.editor.exercises.push({ name: "", sets: 3, reps: 10 });
    } else if (action === "remove-exercise") {
      this.captureEditor();
      this.editor.exercises.splice(Number(button.dataset.index), 1);
    } else if (action === "delete") {
      const plan = this.plans.find((item) => item.id === button.dataset.id);
      if (!plan || !window.confirm(`„${plan.title}“ wirklich löschen?`)) return;
      this.busy = true;
      this.render();
      try {
        await this._hass.callWS({ type: `${DOMAIN}/plans/delete`, plan_id: plan.id });
        this.plans = this.plans.filter((item) => item.id !== plan.id);
      } catch (error) {
        this.error = `Der Trainingsplan konnte nicht gelöscht werden: ${this.errorMessage(error)}`;
      } finally {
        this.busy = false;
      }
    }
    this.render();
    if (this.editor && (action === "new" || action === "edit")) {
      this.shadowRoot.querySelector('[name="title"]')?.focus();
    }
    if (action === "add-exercise") {
      this.shadowRoot.querySelector(".exercise:last-child [name=exercise_name]")?.focus();
    }
  }

  async onSubmit(event) {
    event.preventDefault();
    if (this.busy || !this.editor) return;
    this.captureEditor();
    const plan = {
      title: this.editor.title,
      description: this.editor.description,
      exercises: this.editor.exercises.map((exercise) => ({
        name: exercise.name,
        sets: Number(exercise.sets),
        reps: Number(exercise.reps),
      })),
    };
    const request = { type: `${DOMAIN}/plans/save`, plan };
    if (this.editor.id) request.plan_id = this.editor.id;
    this.busy = true;
    this.error = "";
    this.render();
    try {
      const saved = await this._hass.callWS(request);
      const index = this.plans.findIndex((item) => item.id === saved.id);
      if (index === -1) this.plans = [...this.plans, saved];
      else this.plans = this.plans.map((item) => item.id === saved.id ? saved : item);
      this.editor = null;
    } catch (error) {
      this.error = `Der Trainingsplan konnte nicht gespeichert werden: ${this.errorMessage(error)}`;
    } finally {
      this.busy = false;
      this.render();
    }
  }

  renderHeader() {
    const menu = this.shadowRoot.querySelector(".menu");
    if (menu) menu.hidden = !this._narrow;
  }

  renderList() {
    if (this.loading) return '<p class="status" role="status">Trainingspläne werden geladen …</p>';
    if (!this.loaded) return '<button class="secondary" data-action="retry">Erneut versuchen</button>';
    if (!this.plans.length) {
      return `<div class="empty"><ha-icon icon="mdi:clipboard-list-outline"></ha-icon>
        <h2>Noch keine Trainingspläne</h2>
        <p>Erstelle deinen ersten Plan und füge Übungen mit Sätzen und Wiederholungen hinzu.</p>
        <button class="primary" data-action="new">Trainingsplan erstellen</button></div>`;
    }
    return `<div class="plan-list">${this.plans.map((plan) => `
      <article class="plan">
        <div class="plan-content">
          <h2>${escapeHtml(plan.title)}</h2>
          ${plan.description ? `<p class="description">${escapeHtml(plan.description)}</p>` : ""}
          ${plan.exercises.length ? `<ul>${plan.exercises.map((exercise) => `
            <li><span>${escapeHtml(exercise.name)}</span><span class="sets">${exercise.sets} Sätze · ${exercise.reps} Wiederholungen</span></li>`).join("")}</ul>` :
            '<p class="muted">Noch keine Übungen hinzugefügt.</p>'}
        </div>
        <div class="actions">
          <button class="secondary" data-action="edit" data-id="${escapeHtml(plan.id)}">Bearbeiten</button>
          <button class="secondary danger" data-action="delete" data-id="${escapeHtml(plan.id)}">Löschen</button>
        </div>
      </article>`).join("")}</div>`;
  }

  renderEditor() {
    const editor = this.editor;
    return `<form><fieldset ${this.busy ? "disabled" : ""}>
      <div class="section-heading"><div><h2>${editor.id ? "Trainingsplan bearbeiten" : "Neuer Trainingsplan"}</h2>
        <p>Lege die Übungen für deinen Plan fest.</p></div></div>
      <label>Titel *
        <input name="title" value="${escapeHtml(editor.title)}" maxlength="120" required autocomplete="off"></label>
      <label>Beschreibung (optional)
        <textarea name="description" rows="3" maxlength="2000">${escapeHtml(editor.description)}</textarea></label>
      <div class="exercise-heading"><div><h3>Übungen</h3><p>Ergänze so viele Übungen, wie du brauchst.</p></div>
        <button type="button" class="secondary" data-action="add-exercise" ${editor.exercises.length >= 100 ? "disabled" : ""}>Übung hinzufügen</button></div>
      ${editor.exercises.length ? `<div class="exercise-list">${editor.exercises.map((exercise, index) => `
        <div class="exercise">
          <label class="exercise-name">Übung ${index + 1}
            <input name="exercise_name" value="${escapeHtml(exercise.name)}" maxlength="120" required autocomplete="off"></label>
          <label>Sätze<input name="sets" type="number" min="1" max="1000" step="1" value="${escapeHtml(exercise.sets)}" required></label>
          <label>Wiederholungen<input name="reps" type="number" min="1" max="1000" step="1" value="${escapeHtml(exercise.reps)}" required></label>
          <button type="button" class="secondary remove" data-action="remove-exercise" data-index="${index}" aria-label="Übung ${index + 1} entfernen">Entfernen</button>
        </div>`).join("")}</div>` : '<p class="muted exercise-empty">Noch keine Übungen hinzugefügt.</p>'}
      </fieldset>
      <div class="form-actions"><button type="submit" class="primary" ${this.busy ? "disabled" : ""}>${this.busy ? "Speichern …" : "Plan speichern"}</button>
        <button type="button" class="secondary" data-action="cancel" ${this.busy ? "disabled" : ""}>Abbrechen</button></div>
    </form>`;
  }

  render() {
    if (!this.shadowRoot) return;
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; min-height: 100%; color: var(--primary-text-color, #212121); background: var(--primary-background-color, #fafafa); font-family: var(--paper-font-body1_-_font-family, Roboto, sans-serif); }
        * { box-sizing: border-box; }
        header { height: 56px; display: flex; align-items: center; gap: 16px; padding: 0 20px; background: var(--app-header-background-color, var(--primary-color, #03a9f4)); color: var(--app-header-text-color, white); }
        header h1 { font-size: 20px; font-weight: 500; margin: 0; }
        .menu { border: 0; background: transparent; color: inherit; padding: 6px; cursor: pointer; }
        .menu[hidden] { display: none; }
        main { max-width: 1000px; margin: 0 auto; padding: 32px 24px 64px; }
        .heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 24px; }
        h2, h3, p { margin: 0; } h2 { font-size: 20px; font-weight: 500; } h3 { font-size: 16px; font-weight: 500; }
        .heading p, .section-heading p, .exercise-heading p { color: var(--secondary-text-color, #555); margin-top: 6px; line-height: 1.5; }
        button, input, textarea { font: inherit; }
        button { cursor: pointer; border-radius: 4px; min-height: 40px; padding: 8px 16px; font-weight: 500; }
        button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
        button:disabled { opacity: .6; cursor: not-allowed; }
        .primary { color: var(--text-primary-color, white); background: var(--primary-color, #03a9f4); border: 1px solid var(--primary-color, #03a9f4); }
        .secondary { color: var(--primary-text-color, #212121); background: var(--card-background-color, white); border: 1px solid var(--divider-color, #ccc); }
        .secondary:hover:not(:disabled) { background: var(--secondary-background-color, #eee); }
        .primary:hover:not(:disabled) { filter: brightness(.93); }
        .danger { color: var(--error-color, #b00020); }
        .empty, form, .plan { background: var(--card-background-color, white); border: 1px solid var(--divider-color, #ddd); border-radius: var(--ha-card-border-radius, 12px); }
        .empty { text-align: center; padding: 56px 24px; }
        .empty ha-icon { color: var(--primary-color, #03a9f4); --mdc-icon-size: 40px; margin-bottom: 16px; }
        .empty p { max-width: 420px; margin: 10px auto 24px; color: var(--secondary-text-color, #555); line-height: 1.5; }
        .plan-list { display: grid; gap: 16px; }
        .plan { padding: 24px; display: flex; gap: 24px; justify-content: space-between; align-items: flex-start; }
        .plan-content { min-width: 0; flex: 1; } .plan h2 { overflow-wrap: anywhere; }
        .description { white-space: pre-wrap; overflow-wrap: anywhere; margin-top: 8px; line-height: 1.5; color: var(--secondary-text-color, #555); }
        ul { list-style: none; padding: 0; margin: 16px 0 0; } li { display: flex; justify-content: space-between; gap: 16px; padding: 9px 0; border-top: 1px solid var(--divider-color, #ddd); overflow-wrap: anywhere; }
        .sets { color: var(--secondary-text-color, #555); text-align: right; white-space: nowrap; }
        .actions, .form-actions { display: flex; flex-wrap: wrap; gap: 8px; }
        .muted, .status { color: var(--secondary-text-color, #555); } .plan .muted { margin-top: 16px; }
        .error { padding: 14px 16px; margin-bottom: 20px; border: 1px solid var(--error-color, #b00020); border-radius: 4px; color: var(--error-color, #b00020); overflow-wrap: anywhere; }
        form { padding: 24px; } fieldset { border: 0; padding: 0; margin: 0; min-width: 0; } .section-heading { margin-bottom: 24px; }
        label { display: grid; gap: 8px; font-size: 14px; font-weight: 500; margin-bottom: 20px; }
        input, textarea { display: block; width: 100%; color: var(--primary-text-color, #212121); background: var(--input-fill-color, var(--secondary-background-color, #f3f3f3)); border: 1px solid var(--divider-color, #bbb); border-radius: 4px; padding: 10px 12px; }
        textarea { resize: vertical; }
        .exercise-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin: 28px 0 16px; }
        .exercise { display: grid; grid-template-columns: minmax(140px, 1fr) 100px 140px auto; align-items: end; gap: 12px; border-top: 1px solid var(--divider-color, #ddd); padding-top: 16px; }
        .exercise label { margin-bottom: 16px; } .exercise .remove { margin-bottom: 16px; }
        .exercise-empty { padding: 12px 0 20px; }
        .form-actions { border-top: 1px solid var(--divider-color, #ddd); padding-top: 20px; }
        @media (max-width: 640px) {
          main { padding: 24px 16px 48px; } .heading, .exercise-heading { align-items: flex-start; flex-direction: column; }
          .plan { flex-direction: column; gap: 16px; padding: 20px; } .plan-content { width: 100%; }
          li { flex-direction: column; gap: 4px; } .sets { text-align: left; }
          form { padding: 20px; } .exercise { grid-template-columns: 1fr 1fr; }
          .exercise-name { grid-column: 1 / -1; } .exercise .remove { grid-column: 1 / -1; justify-self: start; }
        }
      </style>
      <header><button class="menu" data-action="menu" aria-label="Menü öffnen" ${this._narrow ? "" : "hidden"}><ha-icon icon="mdi:menu"></ha-icon></button><h1>Training</h1></header>
      <main><div class="heading"><div><h2>Trainingspläne</h2><p>Deine Übungen an einem Ort.</p></div>
        ${!this.editor && this.loaded && this.plans.length ? '<button class="primary" data-action="new">Neuer Trainingsplan</button>' : ""}</div>
        ${this.error ? `<div class="error" role="alert">${escapeHtml(this.error)}</div>` : ""}
        ${this.editor ? this.renderEditor() : this.renderList()}
      </main>`;
  }
}

customElements.define("home-assisted-gym-panel", HomeAssistedGymPanel);
