
let port = null;
let reader = null;
let connected = false;
let currentMode = "AUTO";

const decoder = new TextDecoder();
const encoder = new TextEncoder();

// =====================================
// CONNECTION DISPLAY
// =====================================

function showConnection(status) {

  connected = status;

  document.getElementById("connection").textContent =
    status ? "Connected" : "Disconnected";

  document.getElementById("connectionDot")
    .classList.toggle("connected", status);

  document.getElementById("connectBtn").textContent =
    status ? "Connected" : "Connect Arduino";

  updateControls();
}

// =====================================
// BUTTON ENABLE / DISABLE
// =====================================

function updateControls() {

  const manual =
    connected && currentMode === "MANUAL";

  document.getElementById("motorOnBtn").disabled =
    !manual;

  document.getElementById("motorOffBtn").disabled =
    !manual;

  document.getElementById("motorHint").textContent =
    !connected
      ? "Connect Arduino first."
      : manual
        ? "Manual mode active. Motor operation depends on rain and tank safety checks."
        : "Auto mode active. Select Manual Mode to control the motor.";
}

// =====================================
// CONNECT ARDUINO
// =====================================

async function connectArduino() {

  if (!("serial" in navigator)) {

    alert(
      "Web Serial is not supported. Open this website in Chrome or Edge on your computer."
    );

    return;
  }

  try {

    port = await navigator.serial.requestPort();

    await port.open({
      baudRate: 9600
    });

    showConnection(true);

    let buffer = "";

    reader = port.readable.getReader();

    while (connected) {

      const result = await reader.read();

      if (result.done) {
        break;
      }

      buffer += decoder.decode(
        result.value,
        { stream: true }
      );

      const lines = buffer.split("\n");

      buffer = lines.pop();

      for (let line of lines) {

        line = line.trim();

        if (line.startsWith("{")) {

          try {

            const data = JSON.parse(line);

            updateDashboard(data);

          } catch (error) {

            console.log("Invalid data:", line);

          }
        }
      }
    }

  } catch (error) {

    console.error(error);

    alert(
      "Connection failed. Check Arduino USB connection and browser permissions."
    );

  } finally {

    connected = false;
    showConnection(false);

    if (reader) {

      try {
        reader.releaseLock();
      } catch (error) {}

      reader = null;
    }

    if (port) {

      try {
        await port.close();
      } catch (error) {}

      port = null;
    }
  }
}

// =====================================
// SEND COMMAND TO ARDUINO
// =====================================

async function sendCommand(command) {

  if (!connected || !port || !port.writable) {

    alert("Connect Arduino first.");

    return false;
  }

  try {

    const writer = port.writable.getWriter();

    await writer.write(
      encoder.encode(command + "\n")
    );

    writer.releaseLock();

    return true;

  } catch (error) {

    console.error("Command error:", error);

    alert("Unable to send command to Arduino.");

    return false;
  }
}

// =====================================
// AUTO / MANUAL MODE
// =====================================

async function setMode(mode) {

  if (!connected) {

    alert("Connect Arduino first.");

    return;
  }

  if (mode !== "AUTO" && mode !== "MANUAL") {
    return;
  }

  const success = await sendCommand(
    "MODE:" + mode
  );

  if (success) {

    currentMode = mode;

    document.getElementById("currentMode").textContent =
      mode;

    updateControls();
  }
}

// =====================================
// MOTOR ON / OFF BUTTONS
// =====================================

async function controlMotor(action) {

  if (!connected) {

    alert("Connect Arduino first.");

    return;
  }

  if (currentMode !== "MANUAL") {

    alert("Select MANUAL MODE first.");

    return;
  }

  if (action !== "ON" && action !== "OFF") {
    return;
  }

  await sendCommand("MOTOR:" + action);
}

// =====================================
// DISPLAY SENSOR VALUES
// =====================================

function showValue(id, value, unit = "") {

  document.getElementById(id).textContent =
    value === null || value === undefined
      ? "--"
      : value + unit;
}

// =====================================
// UPDATE WEBSITE DASHBOARD
// =====================================

function updateDashboard(data) {

  // Crop height
  showValue("crop", data.cropHeight, " cm");

  // Tank water
  showValue("water", data.waterPercentage, " %");

  // Temperature
  showValue("temperature", data.temperature, " °C");

  // Humidity
  showValue("humidity", data.humidity, " %");

  // Soil
  showValue("soil", data.soilValue);

  document.getElementById("soilStatus").textContent =
    data.soilStatus ?? "--";

  // Light
  showValue("light", data.lightValue);

  document.getElementById("lightStatus").textContent =
    data.lightStatus ?? "--";

  // Rain
  document.getElementById("rain").textContent =
    data.rainValue ?? "--";

  document.getElementById("rainCondition").textContent =
    data.rainStatus ?? "--";

  // Tank status
  document.getElementById("tankCondition").textContent =
    data.tankStatus ?? "--";

  // Tank progress bar
  const waterBar =
    document.getElementById("waterBar");

  waterBar.style.width =
    data.waterPercentage === null
      ? "0%"
      : Math.max(
          0,
          Math.min(100, data.waterPercentage)
        ) + "%";

  // Motor status
  document.getElementById("motor").textContent =
    data.motor ? "ON" : "OFF";

  document.getElementById("motor").style.color =
    data.motor ? "#25804b" : "#c34a3e";

  // Current mode
  if (data.mode) {

    currentMode = data.mode;

    document.getElementById("currentMode").textContent =
      currentMode;
  }

  updateControls();

  // Recommendation
  document.getElementById("recommendation").textContent =
    data.recommendation ?? "Waiting for data";

  // Last update
  document.getElementById("updated").textContent =
    new Date().toLocaleTimeString();
}
