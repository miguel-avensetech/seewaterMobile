import { Text } from 'react-native';
import { router } from 'expo-router';
import { authApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { TextField } from '../../components/TextField';
import { AddressFields, addressFromUser, addressPayload, isAddressChosen, validateAddress } from '../../components/AddressFields';
import { Button, Notice, Screen } from '../../components/ui';
import { useForm, rules } from '../../hooks/useForm';
import { space, type, useTheme } from '../../theme';

export default function EditProfileScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const form = useForm(
    { fullName: user?.fullName ?? '', phone: user?.phone ?? '', address: addressFromUser(user) },
    {
      // Older accounts keep their typed address until all three dropdowns are chosen.
      validate: (v) => ({ fullName: rules.required(v.fullName, 'Full name'), phone: rules.phone(v.phone), ...validateAddress(v.address, { required: Boolean(user?.addressParts) }) }),
      onSubmit: async (v) => {
        const { user: updated } = await authApi.updateProfile({ fullName: v.fullName.trim(), phone: v.phone.trim(), ...(isAddressChosen(v.address) && addressPayload(v.address)) });
        await updateUser(updated);
        toast.success('Profile updated');
        router.back();
      },
    },
  );

  return (
    <Screen edges={[]}>
      {form.formError ? <Notice tone="crit" title={form.formError} style={{ marginBottom: space.lg }} /> : null}
      <TextField label="Full name" required value={form.values.fullName} onChangeText={form.set('fullName')} error={form.errors.fullName} autoComplete="name" />
      <TextField label="Email" value={user?.email} editable={false} hint="Contact MCWD to change the email on your account." />
      <TextField label="Mobile number" value={form.values.phone} onChangeText={form.set('phone')} error={form.errors.phone} keyboardType="phone-pad" />
      <Text style={[type.subheading, { marginBottom: space.md, marginTop: space.xs }]}>Home address</Text>
      <AddressFields
        value={form.values.address}
        onChange={form.set('address')}
        errors={form.errors}
        onClearErrors={(keys) => form.setErrors((e) => ({ ...e, ...Object.fromEntries(keys.map((k) => [k, undefined])) }))}
        required={Boolean(user?.addressParts)}
        legacyAddress={user?.addressParts ? null : user?.address}
      />
      <Button title="Save changes" onPress={form.submit} loading={form.submitting} />
    </Screen>
  );
}
