import { memo, useMemo } from "react";
import * as Haptics from "expo-haptics";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SRV_SEAT_LAYOUT } from "../lib/shared";
import { COLORS } from "../theme";

interface SeatButtonProps {
  seatId: string;
  col: number;
  isBooked: boolean;
  isSelected: boolean;
  disabled: boolean;
  onToggleSeat: (seatId: string) => void;
}

// Memoized per-seat so tapping 1 seat only re-renders that seat instead of all 86.
const SeatButton = memo(function SeatButton({
  seatId,
  col,
  isBooked,
  isSelected,
  disabled,
  onToggleSeat,
}: SeatButtonProps) {
  const isLocked = isBooked || disabled;

  const handlePress = () => {
    void Haptics.selectionAsync();
    onToggleSeat(seatId);
  };

  return (
    <Pressable
      disabled={isLocked}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`Seat ${seatId}${isBooked ? ", unavailable" : isSelected ? ", selected" : ", available"}`}
      accessibilityState={{ disabled: isLocked, selected: isSelected }}
      style={[
        styles.seat,
        isBooked && styles.seatBooked,
        !isBooked && disabled && styles.seatDisabled,
        !isBooked && !disabled && !isSelected && styles.seatAvailable,
        isSelected && styles.seatSelected,
      ]}
    >
      <Text
        style={[
          styles.seatLabel,
          isBooked && styles.seatLabelBooked,
          !isBooked && disabled && styles.seatLabelBooked,
          !isBooked && !disabled && !isSelected && styles.seatLabelAvailable,
          isSelected && styles.seatLabelSelected,
        ]}
      >
        {col}
      </Text>
    </Pressable>
  );
});

interface SeatGridProps {
  bookedSeats: string[];
  selectedSeats: string[];
  disabled: boolean;
  onToggleSeat: (seatId: string) => void;
}

export const SeatGrid = memo(function SeatGrid({
  bookedSeats,
  selectedSeats,
  disabled,
  onToggleSeat,
}: SeatGridProps) {
  const bookedSet = useMemo(() => new Set(bookedSeats), [bookedSeats]);
  const selectedSet = useMemo(() => new Set(selectedSeats), [selectedSeats]);

  const renderSeat = (row: string, col: number) => {
    const seatId = `${row}${col}`;
    return (
      <SeatButton
        key={seatId}
        seatId={seatId}
        col={col}
        isBooked={bookedSet.has(seatId)}
        isSelected={selectedSet.has(seatId)}
        disabled={disabled}
        onToggleSeat={onToggleSeat}
      />
    );
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, styles.swatchAvailable]} />
          <Text style={styles.legendText}>Available</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, styles.swatchSelected]} />
          <Text style={styles.legendText}>Selected</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendSwatch, styles.swatchBooked]} />
          <Text style={styles.legendText}>Unavailable</Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.grid}>
          {SRV_SEAT_LAYOUT.map((rowConfig) => (
            <View key={rowConfig.row} style={styles.row}>
              <Text style={styles.rowLabelLeft}>{rowConfig.row}</Text>

              {rowConfig.full ? (
                <View style={styles.seatGroup}>
                  {rowConfig.full.map((col) => renderSeat(rowConfig.row, col))}
                </View>
              ) : (
                <View style={styles.seatGroup}>
                  {(rowConfig.left || []).map((col) => renderSeat(rowConfig.row, col))}
                  <View style={styles.booth}>
                    <Text style={styles.boothText}>{rowConfig.row === "F" ? "BOOTH" : ""}</Text>
                  </View>
                  {(rowConfig.right || []).map((col) => renderSeat(rowConfig.row, col))}
                </View>
              )}

              <Text style={styles.rowLabelRight}>{rowConfig.row}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.screenWrap}>
        <View style={styles.screenBar} />
        <Text style={styles.screenText}>SCREEN THIS WAY</Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    width: "100%",
    alignItems: "center",
  },
  legend: {
    flexDirection: "row",
    gap: 18,
    marginBottom: 20,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  legendSwatch: {
    width: 14,
    height: 14,
    borderRadius: 4,
  },
  swatchAvailable: {
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  swatchSelected: {
    backgroundColor: COLORS.primary,
  },
  swatchBooked: {
    backgroundColor: "#27272A",
  },
  legendText: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    flexGrow: 1,
    justifyContent: "center",
  },
  grid: {
    gap: 10,
    alignItems: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  rowLabelLeft: {
    width: 16,
    textAlign: "right",
    color: COLORS.textDim,
    fontSize: 12,
    fontWeight: "700",
  },
  rowLabelRight: {
    width: 16,
    textAlign: "left",
    color: COLORS.textDim,
    fontSize: 12,
    fontWeight: "700",
  },
  seatGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  seat: {
    width: 30,
    height: 30,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  seatAvailable: {
    borderWidth: 1,
    borderColor: "rgba(220,28,36,0.75)",
    backgroundColor: "transparent",
  },
  seatSelected: {
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: "#FFFFFF",
  },
  seatBooked: {
    backgroundColor: "#27272A",
  },
  seatDisabled: {
    backgroundColor: "#18181B",
  },
  seatLabel: {
    fontSize: 11,
    fontWeight: "700",
  },
  seatLabelAvailable: {
    color: COLORS.primaryBright,
  },
  seatLabelSelected: {
    color: "#FFFFFF",
  },
  seatLabelBooked: {
    color: "#52525B",
  },
  booth: {
    width: 48,
    height: 26,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bgElevated,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 2,
  },
  boothText: {
    color: COLORS.textDim,
    fontSize: 8,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  screenWrap: {
    width: "82%",
    maxWidth: 340,
    marginTop: 28,
    alignItems: "center",
  },
  screenBar: {
    width: "100%",
    height: 6,
    borderRadius: 999,
    backgroundColor: COLORS.primary,
    opacity: 0.85,
  },
  screenText: {
    marginTop: 8,
    color: COLORS.textDim,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2,
  },
});
