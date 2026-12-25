import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';
import { showAlert } from '@/components/dialog';
import { PRIVACY_URL } from '@/constants/legal';

// Scans, Good Bot and recipe imports send the user's data to Anthropic. Apple asks
// apps to say so and get permission first (App Store Guideline 5.1.2(i)), so nothing
// is sent until the user allows it. Kept on this phone and cleared at sign-out.
export const AI_CONSENT_KEY = 'gogood_ai_consent';

let pending: ((allowed: boolean) => void) | null = null;

export async function hasAiConsent(): Promise<boolean> {
  return (await AsyncStorage.getItem(AI_CONSENT_KEY).catch(() => null)) === 'yes';
}

export async function removeAiConsent(): Promise<void> {
  await AsyncStorage.removeItem(AI_CONSENT_KEY);
}

/** True if the user already allowed AI features, or allows them now. */
export async function askAiConsent(): Promise<boolean> {
  if (await hasAiConsent()) return true;
  pending?.(false); // a newer question replaces one still waiting
  return new Promise<boolean>(resolve => {
    pending = resolve;
    const done = (allowed: boolean) => {
      if (pending === resolve) pending = null;
      resolve(allowed);
    };
    const ask = () => showAlert(
      'Allow AI features?',
      'Go Good uses AI made by Anthropic to read your photos, answer in Good Bot and import recipes. When you use these, we send Anthropic:\n\n'
      + '• Food, label and receipt photos you scan\n'
      + '• Good Bot messages, with your name, food list, household size, diet and cooking preferences, including allergies\n'
      + '• Recipe links and text you import\n\n'
      + 'Anthropic does not use this to train its models. You can turn this off any time in the menu.',
      [
        { text: 'Allow', onPress: () => {
          AsyncStorage.setItem(AI_CONSENT_KEY, 'yes').catch(() => {}).then(() => done(true));
        } },
        // Ask again underneath, so the question is waiting when they come back
        { text: 'Read privacy policy', onPress: () => { Linking.openURL(PRIVACY_URL).catch(() => {}); ask(); } },
        { text: 'Not now', style: 'cancel', onPress: () => done(false) },
      ],
    );
    ask();
  });
}
