# ☀️ Solar Panel Power Monitoring and Health Evaluation System

An IoT-based solar panel monitoring system designed to measure, monitor, and evaluate solar energy generation in real time. Built using the **ESP32 microcontroller**, the system collects solar panel performance data, processes electrical parameters, and uploads them to **Google Firebase Realtime Database** for remote monitoring and historical analysis.

The project integrates embedded hardware with a custom web-based dashboard featuring a retro CRT terminal-inspired interface, providing users with real-time insights into solar panel performance and health.

## 🚀 Key Features

- **Real-Time Monitoring:** Measures solar panel voltage, current, and power output.
- **ESP32-Based Data Acquisition:** Uses an ESP32 microcontroller for sensor interfacing and data processing.
- **Cloud Integration:** Sends monitoring data to Firebase Realtime Database through Wi-Fi.
- **Live Web Dashboard:** Displays real-time solar performance metrics without requiring page refreshes.
- **Panel Health Evaluation:** Provides panel health monitoring and status visualization.
- **Data Analytics:** Visualizes historical performance trends through interactive charts.
- **Local LCD Display:** Displays essential monitoring parameters through a 16×2 LCD with I2C.
- **Noise Reduction:** Implements software-based moving-average filtering for improved measurement stability.
- **Time Synchronization:** Uses NTP for accurate timestamping of collected data.
- **Responsive Interface:** Supports monitoring through desktop and mobile browsers.

## 🛠️ Technologies Used

**Hardware**
- ESP32-WROOM-DA Microcontroller
- Solar Photovoltaic Panel
- ACS712 Current Sensor
- Voltage Divider Circuit
- 16×2 LCD with I2C Module

**Software & Communication**
- Arduino IDE
- Embedded C/C++
- Google Firebase Realtime Database
- HTML, CSS and JavaScript
- Firebase SDK
- Wi-Fi (TCP/IP)
- HTTPS
- Network Time Protocol (NTP)

## ⚙️ Working Principle

1. The solar panel generates DC electrical power.
2. The sensing circuit measures the panel's electrical parameters.
3. The ESP32 acquires and processes sensor readings using its ADC.
4. Digital filtering and calibration improve measurement stability.
5. Voltage, current and power values are displayed on the local LCD.
6. The ESP32 transmits timestamped data to Firebase through Wi-Fi.
7. The web dashboard retrieves the cloud data and displays real-time readings and historical analytics.

## 🎯 Project Objectives

- Develop an affordable IoT-based solar monitoring solution.
- Enable continuous monitoring of photovoltaic performance.
- Provide local and remote access to solar panel measurements.
- Maintain historical records for performance analysis.
- Support early identification of potential performance degradation.

## 🔮 Future Scope

- Integration of battery management and energy storage systems.
- Automatic solar tracking using servo motors.
- Expansion to multiple solar panels.
- Advanced fault detection and predictive maintenance.
- Integration with smart energy management systems.

## 👨‍💻 Project Team

- Gokul Sooraj
- Harikrishnan V
- Harinand K

**Department of Electronics and Communication Engineering**  
T K M College of Engineering, Kollam  
Academic Year: 2025–2026

---

*This project was developed as part of our academic curriculum to explore the practical application of embedded systems, IoT, renewable energy monitoring, and cloud-based data visualization.*
