// Plain-language labels, tones and icons for backend status values.
// Icons are Ionicons names (@expo/vector-icons).

export const SYSTEM_STATUS = {
  normal: { label: 'Normal', title: 'Everything looks normal', tone: 'ok', icon: 'checkmark-circle' },
  water_off: { label: 'Water off', title: 'Your water valve is closed', tone: 'info', icon: 'water-outline' },
  high_flow: { label: 'High flow', title: 'Water use is unusually high', tone: 'warn', icon: 'speedometer' },
  offline: { label: 'Offline', title: 'Your device is offline', tone: 'neutral', icon: 'cloud-offline' },
  possible_leak: { label: 'Possible leak', title: 'A possible leak was detected', tone: 'crit', icon: 'warning' },
  critical: { label: 'Critical', title: 'Immediate attention needed', tone: 'crit', icon: 'alert-circle' },
  no_device: { label: 'Not linked', title: 'Link your SeeWater device', tone: 'neutral', icon: 'link' },
};

export const CONNECTION = {
  online: { label: 'Online', tone: 'ok' },
  offline: { label: 'Offline', tone: 'crit' },
  never_connected: { label: 'Waiting for first connection', tone: 'warn' },
  not_activated: { label: 'Awaiting installation', tone: 'warn' },
};

export const FLOW_STATUS = {
  normal: { label: 'Normal', tone: 'ok' },
  high: { label: 'High flow', tone: 'warn' },
  critical: { label: 'Critical', tone: 'crit' },
  unknown: { label: 'Unavailable', tone: 'neutral' },
};

export const ALERT_TYPE = {
  possible_leak: { label: 'Possible leak', icon: 'water', tone: 'crit' },
  vibration_anomaly: { label: 'Vibration anomaly', icon: 'pulse', tone: 'crit' },
  high_flow: { label: 'High water flow', icon: 'speedometer', tone: 'warn' },
  continuous_flow: { label: 'Water running for 30+ minutes', icon: 'time', tone: 'warn' },
  device_offline: { label: 'Device offline', icon: 'cloud-offline', tone: 'neutral' },
  // IOT: Not raised by the server yet. A good trigger: the ESP32 detects a stuck or disconnected
  // piezo/flow sensor (e.g. a constant 0 or 1023) and reports it, and the server then creates this alert.
  sensor_fault: { label: 'Sensor issue', icon: 'hardware-chip', tone: 'warn' },
};

export const SEVERITY = {
  info: { label: 'Info', tone: 'info' },
  warning: { label: 'Warning', tone: 'warn' },
  critical: { label: 'Critical', tone: 'crit' },
};

export const ALERT_STATUS = {
  open: { label: 'Active', tone: 'crit' },
  acknowledged: { label: 'Acknowledged', tone: 'warn' },
  resolved: { label: 'Resolved', tone: 'ok' },
};

export const NOTIFICATION_TYPE = {
  possible_leak: { icon: 'water', tone: 'crit', label: 'Leak alert' },
  vibration_anomaly: { icon: 'pulse', tone: 'crit', label: 'Anomaly' },
  high_flow: { icon: 'speedometer', tone: 'warn', label: 'High flow' },
  usage_threshold: { icon: 'flag', tone: 'warn', label: 'Daily limit' },
  device_offline: { icon: 'cloud-offline', tone: 'neutral', label: 'Device' },
  interruption: { icon: 'construct', tone: 'warn', label: 'Water interruption' },
  valve: { icon: 'git-commit', tone: 'info', label: 'Valve' },
  feedback_response: { icon: 'chatbubble-ellipses', tone: 'aqua', label: 'MCWD reply' },
  system: { icon: 'information-circle', tone: 'info', label: 'System' },
};

export const ANNOUNCEMENT_CATEGORY = {
  service_advisory: { label: 'Service advisory', tone: 'info', icon: 'construct' },
  conservation_reminder: { label: 'Water conservation', tone: 'aqua', icon: 'leaf' },
  customer_tip: { label: 'Customer tip', tone: 'neutral', icon: 'bulb' },
};

export const INTERRUPTION_STATUS = {
  ongoing: { label: 'Ongoing', tone: 'crit' },
  scheduled: { label: 'Scheduled', tone: 'warn' },
  completed: { label: 'Completed', tone: 'ok' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

// Phone alerts the homeowner can turn off (Notification settings). Leak alerts
// and MCWD replies can't be turned off; the in-app inbox always keeps everything.
export const ALERT_PREFERENCES = [
  { key: 'high_flow', icon: 'speedometer', title: 'High water flow', subtitle: 'Flow above your home’s warning level' },
  { key: 'usage_threshold', icon: 'flag', title: 'Daily usage limit', subtitle: 'When today’s use reaches your limit' },
  { key: 'device_offline', icon: 'cloud-offline', title: 'Device offline', subtitle: 'Your SeeWater device stops reporting' },
  { key: 'valve', icon: 'git-commit', title: 'Valve changes', subtitle: 'Water supply turned on or off' },
  { key: 'advisories', icon: 'megaphone', title: 'MCWD advisories', subtitle: 'Water interruptions and announcements' },
];
const PREF_FOR_TYPE = { high_flow: 'high_flow', usage_threshold: 'usage_threshold', device_offline: 'device_offline', valve: 'valve', system: 'advisories', interruption: 'advisories' };
export const wantsPhoneAlert = (prefs, notificationType) => {
  const key = PREF_FOR_TYPE[notificationType];
  return !key || prefs?.[key] !== false;
};

export const COMMAND_STATUS = {
  pending: { label: 'Waiting for device', tone: 'warn' },
  acknowledged: { label: 'Device responded', tone: 'ok' },
  failed: { label: 'Failed', tone: 'crit' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const lookup = (map, key) => map[key] ?? { label: key ? String(key).replaceAll('_', ' ') : '—', tone: 'neutral', icon: 'ellipse' };

// What a homeowner should do for each alert type.
export const RECOMMENDATIONS = {
  possible_leak: [
    'Turn off all taps and water-using appliances, then check whether the flow reading drops to zero.',
    'If water keeps flowing with everything off, shut off the water using the Valve control.',
    'Look for damp walls, floors, ceilings or the sound of running water near the sensor location.',
    'Contact a licensed plumber or MCWD to inspect hidden pipes.',
  ],
  vibration_anomaly: [
    'A piezo sensor has stayed in the red for 10 seconds: the pipe near it is shaking much more than normal.',
    'Listen and look near that sensor for running or spraying water, damp spots or a burst pipe.',
    'If you find water escaping, shut off the water using the Valve control.',
    'If nothing is wrong, the vibration may come from nearby machinery; tell MCWD so the sensor can be recalibrated.',
  ],
  continuous_flow: [
    'Check whether anyone is using water: taps, shower, washing machine, garden hose.',
    'Listen for a toilet that keeps refilling — a common hidden leak.',
    'If nothing is running, answer “No” above and shut off the water with the Valve control.',
  ],
  high_flow: [
    'Check for taps, hoses, toilets or appliances that were left running.',
    'If you can’t find the source, shut off the water using the Valve control and inspect your plumbing.',
    'Very high flow can mean a burst pipe — act quickly to limit water loss.',
  ],
  device_offline: [
    'Make sure the SeeWater device has power.',
    'Check that your home Wi-Fi is working and the device is within range.',
    'Leak detection is paused while the device is offline.',
  ],
};
