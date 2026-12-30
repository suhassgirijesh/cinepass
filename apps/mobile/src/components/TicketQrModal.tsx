import { useEffect, useRef } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as Brightness from "expo-brightness";
import QRCode from "react-native-qrcode-svg";
import { X } from "lucide-react-native";
import type { GroupedTicket } from "../types";
import { COLORS } from "../theme";

interface TicketQrModalProps {
  ticket: GroupedTicket | null;
  onClose: () => void;
}

export function TicketQrModal({ ticket, onClose }: TicketQrModalProps) {
  const previousBrightness = useRef<number | null>(null);

  useEffect(() => {
    if (!ticket || Platform.OS === "web") return undefined;
    let active = true;

    const boost = async () => {
      try {
        const current = await Brightness.getBrightnessAsync();
        if (!active) return;
        previousBrightness.current = current;
        await Brightness.setBrightnessAsync(1);
      } catch {
        // Ignore if device restricts brightness override.
      }
    };
    void boost();

    return () => {
      active = false;
      const restoreVal = previousBrightness.current;
      previousBrightness.current = null;
      if (restoreVal !== null) {
        void Brightness.setBrightnessAsync(restoreVal).catch(() => undefined);
      }
    };
  }, [ticket]);

  if (!ticket || !ticket.ticketToken) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => undefined}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.kicker}>M-TICKET ENTRY PASS</Text>
              <Text style={styles.title} numberOfLines={1}>
                {ticket.movieTitle}
              </Text>
              <Text style={styles.subtitle}>
                {ticket.date} · {ticket.time}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={10}>
              <X size={18} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.qrPanel}>
            <QRCode value={ticket.ticketToken} size={228} backgroundColor="#FFFFFF" color="#09090B" />
            <View style={styles.admitBadge}>
              <Text style={styles.admitBadgeText}>
                ADMITS {ticket.seats.length} {ticket.seats.length === 1 ? "MEMBER" : "MEMBERS"}
              </Text>
            </View>
            <Text style={styles.seats}>
              Seats: {ticket.seats.map((seat) => seat.label).join(", ")}
            </Text>
            <Text style={styles.scanHint}>
              {ticket.allScanned
                ? "Checked in · This QR has already been scanned"
                : "Present this QR code to staff at the entrance"}
            </Text>
          </View>

          <View style={styles.meta}>
            <Text style={styles.metaText}>
              Attendee: <Text style={styles.metaStrong}>{ticket.customerName}</Text>
            </Text>
            <Text style={styles.metaText} numberOfLines={1}>
              {ticket.theaterName}
            </Text>
            <Text style={styles.bookingId}>Booking ID: {ticket.id}</Text>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  headerText: {
    flex: 1,
  },
  kicker: {
    color: COLORS.primarySoft,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.4,
  },
  title: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "900",
    marginTop: 2,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  qrPanel: {
    marginTop: 18,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 22,
    alignItems: "center",
  },
  admitBadge: {
    marginTop: 16,
    backgroundColor: "#18181B",
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
  },
  admitBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  seats: {
    color: "#09090B",
    fontSize: 14,
    fontWeight: "800",
    marginTop: 10,
    textAlign: "center",
  },
  scanHint: {
    color: "#52525B",
    fontSize: 11,
    marginTop: 4,
    textAlign: "center",
  },
  meta: {
    marginTop: 16,
    gap: 4,
  },
  metaText: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  metaStrong: {
    color: COLORS.textSecondary,
    fontWeight: "700",
  },
  bookingId: {
    color: COLORS.textDim,
    fontSize: 10,
    marginTop: 2,
  },
});
