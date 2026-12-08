import LanguageSwitcher from '../i18n/LanguageSwitcher';
import { Pressable, Text, View } from '../i18n/ui';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

// First letter of the user's name, for the round avatar
export function userInitial(name?: string | null): string {
  const first = Array.from((name ?? '').trim())[0];
  return first ? first.toUpperCase() : '♙';
}

// ---- icons: one drawing style (line icons), so nothing looks random ----
type IconProps = { color?: string; size?: number };

function Icon({
  children,
  color = '#042217',
  size = 20,
}: IconProps & { children: ReactNode }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </Svg>
  );
}

const GridIcon = (p: IconProps) => (
  <Icon {...p}>
    <Rect x={4} y={4} width={6.5} height={6.5} rx={1.6} />
    <Rect x={13.5} y={4} width={6.5} height={6.5} rx={1.6} />
    <Rect x={4} y={13.5} width={6.5} height={6.5} rx={1.6} />
    <Rect x={13.5} y={13.5} width={6.5} height={6.5} rx={1.6} />
  </Icon>
);

const PulseIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M3 12h4l2.5-6 4 12 2.5-6H21" />
  </Icon>
);

const ChatIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5z" />
    <Path d="M12 7.5v5M9.5 10h5" />
  </Icon>
);

const LogoutIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
    <Path d="M16 8l4 4-4 4M20 12H9" />
  </Icon>
);

const ChevronIcon = (p: IconProps) => (
  <Icon {...p} size={16}>
    <Path d="M9 6l6 6-6 6" />
  </Icon>
);

const CloseIcon = (p: IconProps) => (
  <Icon {...p} size={18}>
    <Path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);

// ---- one row of the menu ----------------------------------------------
function MenuRow({
  icon,
  label,
  hint,
  onPress,
  danger = false,
  last = false,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  onPress: () => void;
  danger?: boolean;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.row,
        !last && styles.rowLine,
        pressed && styles.rowPressed,
      ]}
    >
      <View style={[styles.iconTile, danger && styles.iconTileDanger]}>
        {icon}
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, danger && styles.rowLabelDanger]}>
          {label}
        </Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      {!danger && <ChevronIcon color="#93A196" />}
    </Pressable>
  );
}

type ProfileMenuProps = {
  onClose: () => void;
  onLogout: () => void;
  onNewChat: () => void;
  onOpenInBody: () => void;
  onOpenDashboard: () => void;
  // The logged-in user (optional while it is loading)
  userName?: string | null;
  userEmail?: string | null;
};

export default function ProfileMenu({
  onClose,
  onLogout,
  onNewChat,
  onOpenInBody,
  onOpenDashboard,
  userName,
  userEmail,
}: ProfileMenuProps) {
  return (
    <View style={styles.overlay}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel="Close"
      />

      <View style={styles.menu}>
        {/* top bar: title and close button */}
        <View style={styles.header}>
          <Text style={styles.title}>Account</Text>
          <Pressable
            onPress={onClose}
            style={styles.closeButton}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <CloseIcon color="#042217" />
          </Pressable>
        </View>

        {/* who is logged in */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{userInitial(userName)}</Text>
          </View>
          <View style={styles.profileText}>
            <Text localize={false} style={styles.profileName} numberOfLines={1}>
              {userName || 'My BALANCE Account'}
            </Text>
            <Text localize={false} style={styles.profileSubtitle} numberOfLines={1}>
              {userEmail || 'Personalized nutrition'}
            </Text>
          </View>
        </View>

        <LanguageSwitcher />
        {/* what the user can open */}
        <Text style={styles.sectionTitle}>MY HEALTH</Text>
        <View style={styles.group}>
          <MenuRow
            icon={<GridIcon color="#042217" />}
            label="My Dashboard"
            hint="Calories, orders and goals"
            onPress={onOpenDashboard}
          />
          <MenuRow
            icon={<PulseIcon color="#042217" />}
            label="InBody analysis"
            hint="Scan, report and progress"
            onPress={onOpenInBody}
            last
          />
        </View>

        <Text style={styles.sectionTitle}>CHAT</Text>
        <View style={styles.group}>
          <MenuRow
            icon={<ChatIcon color="#042217" />}
            label="New conversation"
            onPress={onNewChat}
            last
          />
        </View>

        <View style={[styles.group, styles.logoutGroup]}>
          <MenuRow
            icon={<LogoutIcon color="#B42318" />}
            label="Log Out"
            onPress={onLogout}
            danger
            last
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(4, 34, 23, 0.28)',
  },
  menu: {
    width: '88%',
    maxWidth: 340,
    backgroundColor: '#FDFEFA',
    borderRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 18,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#042217',
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EEF3EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 20,
    backgroundColor: '#042217',
    marginBottom: 18,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#E4ECE2',
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 14,
  },
  avatarText: {
    fontSize: 22,
    fontWeight: '800',
    color: '#042217',
  },
  profileText: {
    flex: 1,
  },
  profileName: {
    fontWeight: '800',
    fontSize: 16,
    color: '#FFFFFF',
  },
  profileSubtitle: {
    marginTop: 3,
    fontSize: 12,
    color: '#B9CDBF',
  },
  sectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: '#718477',
    marginBottom: 8,
    marginStart: 4,
  },
  group: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E1E9DE',
    marginBottom: 16,
    overflow: 'hidden',
  },
  logoutGroup: {
    marginBottom: 0,
    borderColor: '#F3D6D2',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  rowLine: {
    borderBottomWidth: 1,
    borderBottomColor: '#EEF3EC',
  },
  rowPressed: {
    backgroundColor: '#F3F7F1',
  },
  iconTile: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#EAF1E8',
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 12,
  },
  iconTileDanger: {
    backgroundColor: '#FCEBE9',
  },
  rowText: {
    flex: 1,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#042217',
  },
  rowLabelDanger: {
    color: '#B42318',
  },
  rowHint: {
    marginTop: 2,
    fontSize: 12,
    color: '#718477',
  },
});