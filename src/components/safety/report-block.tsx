import { Ionicons } from '@expo/vector-icons';
import { Alert, Pressable } from 'react-native';

import { REPORT_REASONS, blockUser, reportContent, type ReportTarget } from '@/services/safety/moderation';

type SafetyTarget = {
  name: string;
  userId: string;
  targetType: ReportTarget;
  targetId: string;
  onBlocked?: () => void;
};

function finishBlock(target: SafetyTarget) {
  blockUser(target.userId)
    .then(() => {
      Alert.alert('Blocked', `${target.name} is hidden. They cannot message you, and you will not see their posts.`);
      target.onBlocked?.();
    })
    .catch((error: Error) => Alert.alert('Could not block', error.message));
}

function chooseReason(target: SafetyTarget) {
  Alert.alert(`Report ${target.name}`, 'Why are you reporting this?', [
    ...REPORT_REASONS.map((reason) => ({
      text: reason,
      onPress: () => {
        reportContent({
          userId: target.userId,
          targetType: target.targetType,
          targetId: target.targetId,
          reason,
        })
          .then(() =>
            Alert.alert('Report sent', 'Thanks. You can also block them so they disappear right away.', [
              { text: 'Not now', style: 'cancel' },
              { text: 'Block', style: 'destructive', onPress: () => finishBlock(target) },
            ]),
          )
          .catch((error: Error) => Alert.alert('Could not report', error.message));
      },
    })),
    { text: 'Cancel', style: 'cancel' },
  ]);
}

/** Report and block menu. Blocking takes effect immediately. */
export function openSafetyMenu(target: SafetyTarget) {
  Alert.alert(target.name, 'Report this, or block them. Blocking hides them immediately.', [
    { text: 'Report', onPress: () => chooseReason(target) },
    { text: 'Block', style: 'destructive', onPress: () => finishBlock(target) },
    { text: 'Cancel', style: 'cancel' },
  ]);
}

export function SafetyButton({
  target,
  color,
}: {
  target: SafetyTarget;
  color: string;
}) {
  return (
    <Pressable
      onPress={() => openSafetyMenu(target)}
      hitSlop={12}
      accessibilityLabel={`Report or block ${target.name}`}>
      <Ionicons name="flag-outline" size={20} color={color} />
    </Pressable>
  );
}
