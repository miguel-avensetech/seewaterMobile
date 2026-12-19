// Lightweight charts drawn with react-native-svg (bundled with Expo Go).
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { colors, space, themedStyles } from '../theme';
import { flowDigits, fmtNumber } from '../lib/format';

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / p / (v / p > 5 ? 2 : 1)) * p * (v / p > 5 ? 2 : 1);
}

function useWidth() {
  const [w, setW] = useState(0);
  return [w, (e) => setW(e.nativeEvent.layout.width)];
}

/**
 * Bar chart with tap-to-inspect. data: [{ key, label, value }]
 */
export function BarChart({ data, height = 200, color = colors.ocean600, unit = 'L', formatLabel, selectedKey, onSelect, emptyLabel = 'No data' }) {
  const [width, onLayout] = useWidth();
  const padL = 44;
  const padB = 24;
  const max = niceMax(Math.max(...data.map((d) => d.value || 0), 0));
  const chartW = Math.max(0, width - padL);
  const chartH = height - padB;
  const slot = data.length ? chartW / data.length : 0;
  const barW = Math.max(3, Math.min(28, slot * 0.62));
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(chartW / 38))));
  const ticks = [0, 0.5, 1].map((f) => max * f);

  return (
    <View onLayout={onLayout} style={{ height }} accessibilityRole="image" accessibilityLabel={`Bar chart, ${data.length} bars, highest ${fmtNumber(Math.max(...data.map((d) => d.value || 0), 0), 2)} ${unit}`}>
      {width > 0 && (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="bar" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.aqua400} />
              <Stop offset="1" stopColor={color} />
            </LinearGradient>
          </Defs>
          {ticks.map((t) => {
            const y = chartH - (t / max) * (chartH - 8);
            return (
              <G key={t}>
                <Line x1={padL} x2={width} y1={y} y2={y} stroke={colors.line} strokeWidth={1} />
                <SvgText x={padL - 6} y={y + 4} fontSize={10.5} fill={colors.faint} textAnchor="end">
                  {fmtNumber(t, max < 1 ? 2 : max < 10 ? 1 : 0)}
                </SvgText>
              </G>
            );
          })}
          {data.map((d, i) => {
            const h = max ? ((d.value || 0) / max) * (chartH - 8) : 0;
            const x = padL + i * slot + (slot - barW) / 2;
            const selected = selectedKey === d.key;
            return (
              <G key={d.key}>
                <Rect x={x} y={chartH - h} width={barW} height={Math.max(h, d.value ? 2 : 0)} rx={Math.min(5, barW / 2)} fill={selected ? colors.navy800 : 'url(#bar)'} opacity={selectedKey && !selected ? 0.45 : 1} />
                {i % labelEvery === 0 && (
                  <SvgText x={x + barW / 2} y={height - 6} fontSize={10.5} fill={colors.faint} textAnchor="middle">
                    {formatLabel ? formatLabel(d) : d.label}
                  </SvgText>
                )}
              </G>
            );
          })}
        </Svg>
      )}
      {width > 0 && onSelect && (
        <View style={[StyleSheet.absoluteFill, { left: padL, flexDirection: 'row', bottom: padB }]}>
          {data.map((d) => (
            <Pressable key={d.key} style={{ flex: 1 }} onPress={() => onSelect(selectedKey === d.key ? null : d.key)} accessibilityLabel={`${d.label}: ${fmtNumber(d.value, 2)} ${unit}`} />
          ))}
        </View>
      )}
      {!data.some((d) => d.value) && width > 0 ? <Text style={styles.empty}>{emptyLabel}</Text> : null}
    </View>
  );
}

/**
 * Time-series line chart. points: [{ t (ms), v }]; thresholds: [{ v, label, color }]
 */
export function LineChart({ points, height = 180, color = colors.ocean600, thresholds = [], formatX, unit = '' }) {
  const [width, onLayout] = useWidth();
  const padL = 40;
  const padB = 22;
  const chartW = Math.max(0, width - padL - 6);
  const chartH = height - padB - 6;
  const valid = points.filter((p) => p.v != null);
  const maxV = niceMax(Math.max(...valid.map((p) => p.v), ...thresholds.map((t) => t.v), 1) * 1.05);
  const t0 = valid[0]?.t ?? 0;
  const t1 = valid.at(-1)?.t ?? 1;
  const span = Math.max(1, t1 - t0);
  const X = (t) => padL + ((t - t0) / span) * chartW;
  const Y = (v) => 6 + chartH - (v / maxV) * chartH;

  const line = valid.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
  const area = valid.length ? `${line} L${X(t1).toFixed(1)},${Y(0)} L${X(t0).toFixed(1)},${Y(0)} Z` : '';
  const last = valid.at(-1);

  return (
    <View onLayout={onLayout} style={{ height }} accessibilityRole="image" accessibilityLabel={`Line chart with ${valid.length} readings${last ? `, latest ${fmtNumber(last.v, 1)} ${unit}` : ''}`}>
      {width > 0 && valid.length > 1 && (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color} stopOpacity={0.25} />
              <Stop offset="1" stopColor={color} stopOpacity={0.01} />
            </LinearGradient>
          </Defs>
          {[0, 0.5, 1].map((f) => (
            <G key={f}>
              <Line x1={padL} x2={width} y1={Y(maxV * f)} y2={Y(maxV * f)} stroke={colors.line} />
              <SvgText x={padL - 6} y={Y(maxV * f) + 4} fontSize={10.5} fill={colors.faint} textAnchor="end">
                {fmtNumber(maxV * f, maxV < 10 ? 1 : 0)}
              </SvgText>
            </G>
          ))}
          <Path d={area} fill="url(#area)" />
          <Path d={line} stroke={color} strokeWidth={2.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {thresholds.map((th) => (
            <G key={th.label}>
              <Line x1={padL} x2={width} y1={Y(th.v)} y2={Y(th.v)} stroke={th.color} strokeDasharray="5 4" strokeWidth={1.2} />
              <SvgText x={width - 4} y={Y(th.v) - 4} fontSize={10} fill={th.color} textAnchor="end">
                {th.label}
              </SvgText>
            </G>
          ))}
          {last && <Circle cx={X(last.t)} cy={Y(last.v)} r={4} fill={color} stroke="#fff" strokeWidth={2} />}
          {formatX &&
            [t0, t0 + span / 2, t1].map((t, i) => (
              <SvgText key={i} x={i === 0 ? padL : i === 2 ? width - 2 : X(t)} y={height - 4} fontSize={10.5} fill={colors.faint} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>
                {formatX(t)}
              </SvgText>
            ))}
        </Svg>
      )}
      {width > 0 && valid.length <= 1 ? <Text style={styles.empty}>Not enough readings in this period</Text> : null}
    </View>
  );
}

/**
 * Semicircular gauge for the current flow rate against warning/critical levels.
 * value === null renders an "unavailable" state (never a misleading zero).
 */
export function FlowGauge({ value, warning, critical, size = 220 }) {
  const max = Math.max((critical ?? 25) * 1.25, value ?? 0);
  const stroke = 16;
  const r = size / 2 - stroke;
  const cx = size / 2;
  const cy = size / 2;
  const arc = (from, to) => {
    const a0 = Math.PI * (1 - from);
    const a1 = Math.PI * (1 - to);
    const p0 = [cx + r * Math.cos(a0), cy - r * Math.sin(a0)];
    const p1 = [cx + r * Math.cos(a1), cy - r * Math.sin(a1)];
    return `M${p0[0]},${p0[1]} A${r},${r} 0 0 1 ${p1[0]},${p1[1]}`;
  };
  const f = (v) => Math.min(1, Math.max(0, v / max));
  const tone = value == null ? colors.faint : critical != null && value >= critical ? colors.crit : warning != null && value >= warning ? colors.warn : colors.ocean600;

  return (
    <View style={{ width: size, height: size / 2 + 34, alignItems: 'center' }} accessibilityRole="image" accessibilityLabel={value == null ? 'Current flow unavailable' : `Current flow ${fmtNumber(value, flowDigits(value))} liters per minute`}>
      <Svg width={size} height={size / 2 + stroke}>
        <Path d={arc(0, 1)} stroke={colors.neutralBg} strokeWidth={stroke} fill="none" strokeLinecap="round" />
        {warning != null && <Path d={arc(f(warning), critical != null ? f(critical) : 1)} stroke={colors.warnBg} strokeWidth={stroke} fill="none" />}
        {critical != null && <Path d={arc(f(critical), 1)} stroke={colors.critBg} strokeWidth={stroke} fill="none" strokeLinecap="round" />}
        {value != null && value > 0 && <Path d={arc(0, Math.max(0.01, f(value)))} stroke={tone} strokeWidth={stroke} fill="none" strokeLinecap="round" />}
      </Svg>
      <View style={styles.gaugeCenter}>
        <Text style={[styles.gaugeValue, { color: value == null ? colors.faint : colors.ink }]}>{value == null ? '—' : fmtNumber(value, flowDigits(value))}</Text>
        <Text style={styles.gaugeUnit}>{value == null ? 'Unavailable' : 'L/min'}</Text>
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  empty: { position: 'absolute', alignSelf: 'center', top: '40%', fontSize: 13, color: colors.faint },
  gaugeCenter: { position: 'absolute', bottom: 0, alignItems: 'center' },
  gaugeValue: { fontSize: 40, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  gaugeUnit: { fontSize: 13, fontWeight: '600', color: colors.muted, marginTop: -2, marginBottom: space.xs },
}));
