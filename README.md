# ESP32 Playground

A local electronics workbench for wiring a classic ESP32 DevKit, building a visual program, running it against virtual hardware, and exporting an Arduino sketch. No account, external assets, backend, package installation or physical board is required.

## Open the workbench

Open `index.html` in a recent desktop browser. For predictable IndexedDB persistence across reloads use a stable local origin, e.g. `python3 -m http.server 8000 --bind 127.0.0.1`, then visit `http://127.0.0.1:8000`. Private browsing, filesystem-origin policies and clearing site data can remove local saves; export JSON for durable backups.

`node build.mjs` produces a single offline `dist/index.html` suitable for copying to another machine. `node --test '*.test.cjs'` runs the model, interpreter, generator, block editing and import suites on modern Node. There are no package dependencies.

## First experiment

1. The first launch opens **Button Controlled LED**. Returning users keep their last project; choose **Button Controlled LED** in the project-name menu to try the new starter.
2. Select **Run simulation** and hold the pushbutton **SW1** on the circuit. The LED lights only while pressed, including in **3D**. Release anywhere to turn it off. In the pushbutton inspector you can also focus **Hold to press** and hold Space or Enter.
3. Open **GPIO** to see GPIO 27 drop LOW on press and GPIO 14 go HIGH. In **Blocks** and **Code** you can see how the program inverts the pulled-up input. Stop the simulation to drag the switch to a new location.
4. The project menu still includes **LED Blink** for timed blinking, other starter experiments, an empty workbench and saved projects. Export offers the complete project and a standalone `.ino`.

Click or drag library parts to place them. Click their terminals in pairs to wire them. Drag parts to move them; use the inspector or context menu to rotate, duplicate or delete. Wires have their own context menu. Shift-drag pans; use the wheel or the zoom bar to change scale. In **3D**, drag empty space to orbit. The 3D scene reads the same parts, rotations and wires, not a separate schematic.

Button and motion templates accept live input through the part or inspector. Change the light and potentiometer sliders to compare two ADC values. Change DHT11 temperature and humidity to see the OLED update on its next refresh. Serial only displays actual program output; simulation diagnostics are separate.

## Design and execution

| Files | Responsibility |
|---|---|
| `model.js`, `engine.js` | Terminal definitions, breadboard groups, wire nets, starter circuits, virtual GPIO and bounded IR interpreter |
| `blocks.js`, `program.js` | Editable nested statement/expression trees, validation and Arduino code generation |
| `artwork.js`, `workspace.js` | Procedural part illustrations and interactive orthographic circuit views |
| `storage.js` | IndexedDB transactions, project validation and file export |
| `app.js`, `icons.js`, CSS | Inspector, lifecycle, autosave, monitors, deployment and interface |

The local implementation uses native JavaScript, SVG, a custom visual block editor and a projected 3D renderer rather than React, Blockly or Three.js. This keeps both source and production builds usable without a package registry or network connection. The visual workspace tree is the program IR: the interpreter and generator consume it directly; neither parses C++.

## Model boundaries

This is a logical teaching simulator, not SPICE or a CPU emulator. It does not predict current, resistor voltage drops, analog transients, real-time scheduling, contact bounce, RF, or boot timing. Resistors pass logical signals; breadboard strips A–E and F–J are separate per numbered row, with continuous rails. Powered peripherals represent modules rather than bare devices. An OLED models basic text, not arbitrary graphics. GPIO capabilities target the classic ESP32, not S2/S3/C3 variants. Virtual time, not elapsed wall time, determines delays and motion pulses. Browser scheduling can slow simulation; hiding the page pauses it.

## Deploying source

Install the Espressif ESP32 boards package in Arduino IDE, choose the board and port corresponding to your hardware, open the exported sketch and install the libraries it includes (DHT sensor library or Adafruit SSD1306/GFX when used). Check real wiring against the **actual board pinout**, safe 3.3 V levels, LED series resistors and module requirements. Verify/compile in Arduino IDE before uploading. The illustrated logical pin layout is not a physical wiring diagram.

Web Serial transports bytes; an ESP bootloader client would still need a compiled firmware image. This application does not compile, flash, emulate a successful upload, or claim on-device testing.
