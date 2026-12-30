import { useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { ScanLine } from "lucide-react-native";
import { COLORS } from "../theme";

interface NativeTicketScannerProps {
  paused: boolean;
  onScan: (rawValue: string) => void;
}

export function NativeTicketScanner({ paused, onScan }: NativeTicketScannerProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const lastScanRef = useRef<{ value: string; at: number }>({ value: "", at: 0 });

  if (!permission) {
    return (
      <View style={styles.placeholder}>
        <Text style={styles.placeholderText}>Checking camera permission…</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.placeholder}>
        <ScanLine size={28} color={COLORS.primarySoft} />
        <Text style={styles.placeholderTitle}>Camera access needed</Text>
        <Text style={styles.placeholderText}>
          Allow camera permission to scan M-Ticket QR codes at the entrance.
        </Text>
        <Pressable onPress={() => void requestPermission()} style={styles.permissionBtn}>
          <Text style={styles.permissionBtnText}>Allow camera</Text>
        </Pressable>
      </View>
    );
  }

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    if (paused) return;
    const now = Date.now();
    if (lastScanRef.current.value === data && now - lastScanRef.current.at < 2500) {
      return;
    }
    lastScanRef.current = { value: data, at: now };
    onScan(data);
  };

  return (
    <View style={styles.cameraWrap}>
      <CameraView
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={paused ? undefined : handleBarcodeScanned}
      />
      <View pointerEvents="none" style={styles.frameOverlay}>
        <View style={styles.frameBox} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cameraWrap: {
    width: "100%",
    aspectRatio: 1,
    maxHeight: 360,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#000000",
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  camera: {
    flex: 1,
  },
  frameOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  frameBox: {
    width: 210,
    height: 210,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: COLORS.primaryNeon,
  },
  placeholder: {
    width: "100%",
    padding: 28,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    gap: 10,
  },
  placeholderTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "800",
  },
  placeholderText: {
    color: COLORS.textMuted,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  permissionBtn: {
    marginTop: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 12,
  },
  permissionBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
