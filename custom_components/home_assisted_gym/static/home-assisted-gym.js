class HomeAssistedGymPanel extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) {
      return;
    }

    const root = this.attachShadow({ mode: "open" });
    const main = document.createElement("main");
    const heading = document.createElement("h1");
    const message = document.createElement("p");

    heading.textContent = "Home Assisted Gym";
    message.textContent =
      "Hier entsteht die Verwaltung deiner Trainingspläne und Sessions.";

    main.append(heading, message);
    root.append(main);
  }
}

customElements.define("home-assisted-gym-panel", HomeAssistedGymPanel);
