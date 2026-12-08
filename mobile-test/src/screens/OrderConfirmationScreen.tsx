import { Pressable, Text, View } from '../i18n/ui';
import { ScrollView, StyleSheet } from 'react-native';

import BalanceLogo from '../components/BalanceLogo';

type OrderConfirmationScreenProps = {
  onBackToChat: () => void;
};

export default function OrderConfirmationScreen({
  onBackToChat,
}: OrderConfirmationScreenProps) {
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <BalanceLogo size="small" showName />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.successCircle}>
          <Text style={styles.successIcon}>✓</Text>
        </View>

        <Text style={styles.eyebrow}>
          BALANCE • ORDER PREVIEW
        </Text>

        <Text style={styles.title}>
          You&apos;re all set!
        </Text>

        <Text style={styles.subtitle}>
          Your meal selection is ready.
          This is a preview of the confirmation experience.
        </Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            Your Balance Journey Continues
          </Text>

          <Text style={styles.cardText}>
            Healthy choices should feel simple,
            personal, and enjoyable.
          </Text>

          <View style={styles.divider} />

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>
              Order Status
            </Text>
            <Text style={styles.infoValue}>
              Demo Preview
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>
              Payment Status
            </Text>
            <Text style={styles.infoValue}>
              Not Processed
            </Text>
          </View>
        </View>

        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            No real order has been submitted.
            No payment has been collected.
          </Text>
        </View>

        <Pressable
          style={styles.primaryButton}
          onPress={onBackToChat}
          accessibilityRole="button"
          accessibilityLabel="Back to BALANCE AI"
        >
          <Text style={styles.primaryButtonText}>
            Back to BALANCE AI →
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F6F8F2',
  },

  header: {
    paddingHorizontal: 22,
    paddingTop: 60,
    paddingBottom: 18,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#DFE8DC',
  },

  content: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 55,
    paddingBottom: 45,
    alignItems: 'center',
  },

  successCircle: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: '#E2ECE1',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },

  successIcon: {
    fontSize: 54,
    color: '#376148',
    fontWeight: '700',
  },

  eyebrow: {
    color: '#718977',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 12,
  },

  title: {
    fontFamily: 'Georgia',
    fontSize: 35,
    color: '#042217',
    textAlign: 'center',
  },

  subtitle: {
    color: '#64766B',
    fontSize: 14,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 14,
    marginBottom: 32,
  },

  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: '#E1E9DD',
  },

  cardTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#042217',
    marginBottom: 12,
  },

  cardText: {
    color: '#64766B',
    fontSize: 13,
    lineHeight: 21,
  },

  divider: {
    height: 1,
    backgroundColor: '#E4EBE1',
    marginVertical: 20,
  },

  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 13,
  },

  infoLabel: {
    color: '#718477',
    fontSize: 12,
  },

  infoValue: {
    color: '#042217',
    fontSize: 12,
    fontWeight: '700',
  },

  notice: {
    width: '100%',
    padding: 17,
    borderRadius: 16,
    backgroundColor: '#FFF6E9',
    marginTop: 20,
  },

  noticeText: {
    color: '#846740',
    fontSize: 12,
    lineHeight: 20,
    textAlign: 'center',
  },

  primaryButton: {
    width: '100%',
    backgroundColor: '#042217',
    paddingVertical: 18,
    borderRadius: 28,
    alignItems: 'center',
    marginTop: 27,
  },

  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
