import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { placesApi } from '../api/endpoints';
import { TextField } from './TextField';
import { Button } from './ui';
import { colors, radius, space, themedStyles, type } from '../theme';

// Philippine address: Province → City/Municipality → Barangay (lists from the server,
// PSA's PSGC), then Street and Block & Lot typed by the user (optional).

export const emptyAddress = { provinceCode: '', provinceName: '', cityCode: '', cityName: '', barangayCode: '', barangayName: '', street: '', blockLot: '' };

/** Address state for a form, from a user record (older users only have a typed address). */
export const addressFromUser = (user) => ({ ...emptyAddress, ...(user?.addressParts ?? {}) });

/** Fields the server expects (it looks the names up itself). */
export const addressPayload = (a) => ({ provinceCode: a.provinceCode, cityCode: a.cityCode, barangayCode: a.barangayCode, street: a.street.trim(), blockLot: a.blockLot.trim() });

export const isAddressChosen = (a) => Boolean(a.provinceCode && a.cityCode && a.barangayCode);

export function validateAddress(a, { required = true } = {}) {
  if (!required && !a.provinceCode) return {};
  return {
    provinceCode: a.provinceCode ? null : 'Choose your province',
    cityCode: a.cityCode ? null : 'Choose your city or municipality',
    barangayCode: a.barangayCode ? null : 'Choose your barangay',
  };
}

const ADDRESS_ERROR_KEYS = ['provinceCode', 'cityCode', 'barangayCode'];

/**
 * value: address state (emptyAddress shape). onChange(next). errors: form errors keyed
 * provinceCode / cityCode / barangayCode. onClearErrors(keys) clears them when changed.
 */
export function AddressFields({ value, onChange, errors = {}, onClearErrors, required = true, legacyAddress }) {
  const [picker, setPicker] = useState(null); // 'province' | 'city' | 'barangay'

  function pick(kind, item) {
    if (kind === 'province') {
      if (item.code !== value.provinceCode) onChange({ ...value, provinceCode: item.code, provinceName: item.name, cityCode: '', cityName: '', barangayCode: '', barangayName: '' });
    } else if (kind === 'city') {
      if (item.code !== value.cityCode) onChange({ ...value, cityCode: item.code, cityName: item.name, barangayCode: '', barangayName: '' });
    } else {
      onChange({ ...value, barangayCode: item.code, barangayName: item.name });
    }
    onClearErrors?.(ADDRESS_ERROR_KEYS);
    setPicker(null);
  }

  const lists = {
    province: { title: 'Province', load: () => placesApi.provinces(), selected: value.provinceCode, search: 'Search province' },
    city: { title: value.provinceName ? `City / Municipality in ${value.provinceName}` : 'City / Municipality', load: () => placesApi.cities(value.provinceCode), selected: value.cityCode, search: 'Search city or municipality' },
    barangay: { title: value.cityName ? `Barangay in ${value.cityName}` : 'Barangay', load: () => placesApi.barangays(value.cityCode), selected: value.barangayCode, search: 'Search barangay' },
  };

  return (
    <View>
      {legacyAddress && !value.provinceCode ? (
        <Text style={[type.small, { marginBottom: space.md }]}>
          Current address: {legacyAddress}
          {'\n'}Choose your province, city and barangay below to update it.
        </Text>
      ) : null}
      <SelectField label="Province" required={required} icon="map-outline" value={value.provinceName} placeholder="Choose province" error={errors.provinceCode} onPress={() => setPicker('province')} />
      <SelectField
        label="City / Municipality"
        required={required}
        icon="business-outline"
        value={value.cityName}
        placeholder={value.provinceCode ? 'Choose city or municipality' : 'Choose a province first'}
        disabled={!value.provinceCode}
        error={errors.cityCode}
        onPress={() => setPicker('city')}
      />
      <SelectField
        label="Barangay"
        required={required}
        icon="location-outline"
        value={value.barangayName}
        placeholder={value.cityCode ? 'Choose barangay' : 'Choose a city first'}
        disabled={!value.cityCode}
        error={errors.barangayCode}
        onPress={() => setPicker('barangay')}
      />
      <TextField label="Street" icon="trail-sign-outline" value={value.street} onChangeText={(street) => onChange({ ...value, street })} placeholder="e.g. A.C. Cortes Ave." hint="Optional" maxLength={120} error={errors.street} />
      <TextField label="Block & Lot" icon="home-outline" value={value.blockLot} onChangeText={(blockLot) => onChange({ ...value, blockLot })} placeholder="e.g. Blk 3 Lot 5" hint="Optional" maxLength={60} error={errors.blockLot} />
      {picker ? <PlacePicker key={picker} visible {...lists[picker]} onClose={() => setPicker(null)} onPick={(item) => pick(picker, item)} /> : null}
    </View>
  );
}

function SelectField({ label, required, icon, value, placeholder, disabled, error, onPress }) {
  return (
    <View style={{ marginBottom: space.lg }}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={{ color: colors.crit }}> *</Text> : null}
      </Text>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || placeholder}`}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [styles.box, error && styles.errorBox, disabled && styles.disabled, pressed && { opacity: 0.7 }]}
      >
        <Ionicons name={icon} size={18} color={colors.faint} />
        <Text style={[styles.value, !value && { color: colors.faint }]} numberOfLines={1}>
          {value || placeholder}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.muted} />
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

// Accent-insensitive search: "penablanca" finds "Peñablanca", "las pinas" finds "Las Piñas".
const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function PlacePicker({ visible, title, search, load, selected, onClose, onPick }) {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    load()
      .then((list) => alive && setItems(list))
      .catch((err) => alive && setError(err.message || 'Couldn’t load the list.'));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const shown = useMemo(() => {
    if (!items) return [];
    const q = fold(query.trim());
    return q ? items.filter((i) => fold(i.name).includes(q)) : items;
  }, [items, query]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined} onRequestClose={onClose}>
      <View style={[styles.sheet, { paddingTop: Platform.OS === 'ios' ? space.lg : insets.top + space.md }]}>
        <View style={styles.header}>
          <Text style={[type.heading, { flex: 1 }]} numberOfLines={2} accessibilityRole="header">
            {title}
          </Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={26} color={colors.ink} />
          </Pressable>
        </View>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.faint} />
          <TextInput value={query} onChangeText={setQuery} placeholder={search} placeholderTextColor={colors.faint} style={styles.searchInput} autoCorrect={false} autoFocus={Platform.OS === 'ios'} clearButtonMode="while-editing" accessibilityLabel={search} />
        </View>
        {error ? (
          <View style={styles.center}>
            <Text style={[type.body, { textAlign: 'center', marginBottom: space.lg }]}>{error}</Text>
            <Button title="Try again" variant="secondary" onPress={() => {
              setError(null);
              setAttempt((a) => a + 1);
            }} />
          </View>
        ) : !items ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.ocean600} />
          </View>
        ) : (
          <FlatList
            data={shown}
            keyExtractor={(i) => i.code}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={30}
            contentContainerStyle={{ paddingBottom: insets.bottom + space.xl }}
            ListEmptyComponent={<Text style={[type.body, { textAlign: 'center', marginTop: space.xl }]}>No match for “{query}”.</Text>}
            renderItem={({ item }) => (
              <Pressable onPress={() => onPick(item)} accessibilityRole="button" accessibilityState={{ selected: item.code === selected }} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.ocean50 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowText}>{item.name}</Text>
                  {item.type ? <Text style={type.caption}>{item.type === 'city' ? 'City' : 'Municipality'}</Text> : null}
                </View>
                {item.code === selected ? <Ionicons name="checkmark" size={20} color={colors.ocean600} /> : null}
              </Pressable>
            )}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  label: { fontSize: 13.5, fontWeight: '700', color: colors.inkSoft, marginBottom: 6 },
  box: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.lineStrong, backgroundColor: colors.surface, paddingHorizontal: space.md },
  errorBox: { borderColor: colors.crit },
  disabled: { opacity: 0.55 },
  value: { flex: 1, fontSize: 16, color: colors.ink },
  error: { fontSize: 12.5, fontWeight: '600', color: colors.critDark, marginTop: 5 },
  sheet: { flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center', backgroundColor: colors.canvas, paddingHorizontal: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.md },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.lineStrong, backgroundColor: colors.surface, paddingHorizontal: space.md, marginBottom: space.sm },
  searchInput: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: 10 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: space.sm, borderBottomWidth: 1, borderBottomColor: colors.line },
  rowText: { fontSize: 16, color: colors.ink },
}));
