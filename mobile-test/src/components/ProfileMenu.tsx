import { Pressable, StyleSheet, Text, View } from 'react-native';

type ProfileMenuProps = {
  onClose: () => void;
  onLogout: () => void;
};

export default function ProfileMenu({
  onClose,
  onLogout,
}: ProfileMenuProps) {
  return (
    <View style={styles.overlay}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel="Close profile menu"
      />

      <View style={styles.menu}>
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.backButton}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>

          <Text style={styles.title}>Profile & Settings</Text>
        </View>

        <View style={styles.profileSection}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>♙</Text>
          </View>

          <View>
            <Text style={styles.profileName}>My BALANCE Account</Text>
            <Text style={styles.profileSubtitle}>
              Personalized nutrition
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <Text style={styles.sectionTitle}>ACCOUNT</Text>

        {[
          ['♙', 'My Profile'],
          ['◎', 'My Nutrition Goals'],
          ['▣', 'My Orders'],
          ['⚙', 'Settings'],
        ].map(([symbol, label]) => (
          <View key={label} style={styles.menuItem}>
            <Text style={styles.itemIcon}>{symbol}</Text>
            <Text style={styles.itemText}>{label}</Text>
            <Text style={styles.comingSoon}>Soon</Text>
          </View>
        ))}

        <View style={styles.divider} />

        <Pressable
          style={styles.logoutButton}
          onPress={onLogout}
          accessibilityRole="button"
          accessibilityLabel="Log out"
        >
          <Text style={styles.logoutIcon}>↪</Text>
          <Text style={styles.logoutText}>Log Out</Text>
        </Pressable>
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
  },
  backdrop: {
    position: 'absolute',
top: 0,
right: 0,
bottom: 0,
left: 0,
  },
  menu: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FDFEFA',
    borderRadius: 26,
    padding: 22,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 18,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  backButton: {
    marginRight: 14,
    padding: 4,
  },
  backText: {
    fontSize: 30,
    color: '#042217',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#042217',
  },
  profileSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 22,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E4ECE2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 26,
    color: '#042217',
  },
  profileName: {
    fontWeight: '800',
    fontSize: 14,
    color: '#042217',
  },
  profileSubtitle: {
    marginTop: 4,
    fontSize: 11,
    color: '#718477',
  },
  divider: {
    height: 1,
    backgroundColor: '#E1E9DE',
    marginVertical: 14,
  },
  sectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: '#718477',
    marginBottom: 12,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 49,
  },
  itemIcon: {
    fontSize: 20,
    color: '#376748',
    width: 34,
  },
  itemText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#294C36',
  },
  comingSoon: {
    fontSize: 10,
    color: '#93A196',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  logoutIcon: {
    fontSize: 22,
    color: '#B42318',
    width: 34,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#B42318',
  },
});
