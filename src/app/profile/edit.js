import { router } from 'expo-router';
import { authApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { TextField } from '../../components/TextField';
import { Button, Notice, Screen } from '../../components/ui';
import { useForm, rules } from '../../hooks/useForm';
import { space, useTheme } from '../../theme';

export default function EditProfileScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const form = useForm(
    { fullName: user?.fullName ?? '', phone: user?.phone ?? '', address: user?.address ?? '' },
    {
      validate: (v) => ({ fullName: rules.required(v.fullName, 'Full name'), phone: rules.phone(v.phone) }),
      onSubmit: async (v) => {
        const { user: updated } = await authApi.updateProfile({ fullName: v.fullName.trim(), phone: v.phone.trim(), address: v.address.trim() });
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
      <TextField label="Home address" value={form.values.address} onChangeText={form.set('address')} error={form.errors.address} multiline />
      <Button title="Save changes" onPress={form.submit} loading={form.submitting} />
    </Screen>
  );
}
