import { lazy, Suspense, useState, useEffect, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  Ticket,
  IndianRupee,
  Users,
  LogOut,
  Search,
  Download,
  Mail,
  Trash2,
  Lock,
  Unlock,
  Save,
  QrCode,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  CalendarDays,
  Crown,
  UserCheck,
  Clock,
  MessageSquare,
  RefreshCw,
} from "lucide-react";
import { supabase } from "../supabaseClient";
import { dateTimeInputToIso, dateTimeInputValue, formatShowDateLong, formatScheduleTime, formatShowTime, toTimeInputValue } from "../utils/showSchedule";
import AdminSeatMapPicker from "../components/AdminSeatMapPicker";
import TicketScannerPanel from "../components/TicketScannerPanel";
import { PageSkeleton, SkeletonBlock } from "../components/Skeletons";
import {
  applyScannerRealtimeChange,
  formatRemainingTime,
  getScannerGrantStatus,
  SCANNER_ADMIN_COLUMNS,
} from "../utils/scannerAccess";

const AdminVipSection = lazy(() => import("../components/AdminVipSection"));
const AdminScannersSection = lazy(() => import("../components/AdminScannersSection"));
const AdminFeedbackSection = lazy(() => import("../components/AdminFeedbackSection"));
import { compareSeats, formatShowSlot, getSeatInputDiagnostics, groupVipBlocks, makeBlockKey, makeShowSlotKey, parseSeatList, sortSeats } from "../utils/seatBlocks";
import { DEFAULT_ESTIMATED_FEE_PER_SEAT_PAISE, formatInrFromPaise, summarizeRevenueByShow } from "../utils/revenue";
import { groupBookingsByOrder } from "../utils/bookings";

async function getFunctionErrorMessage(error, fallback) {
  const response = error?.context;
  if (response && typeof response.clone === "function") {
    try {
      const body = await response.clone().json();
      if (typeof body?.error === "string" && body.error.trim()) return body.error;
    } catch {
      // Fall through to the client error message when the response isn't JSON.
    }
  }
  return error?.message || fallback;
}

const BOOKING_ADMIN_COLUMNS =
  "id,booking_id,user_id,movie_title,theater_name,show_date,show_time,seat,customer_name,customer_email,price,status,payment_method,payment_id,ticket_token,scanned_at,created_at";
const HOLD_ADMIN_COLUMNS =
  "id,movie_title,theater_name,show_date,show_time,seat,customer_name,reservation_expires_at,status";
const SEAT_BLOCK_ADMIN_COLUMNS =
  "movie_title,theater_name,show_date,show_time,seat,block_type,vip_name,vip_notes,block_reference,checked_in_at,checked_in_by,created_at";
const SHOW_ADMIN_COLUMNS =
  "id,movie_title,theater_name,show_date,show_time,format,is_active,booking_opens_at,booking_closes_at";
const PAYMENT_FEE_ADMIN_COLUMNS =
  "payment_id,booking_id,amount_paise,fee_paise,tax_paise,net_paise,method,fetched_at";
const FEEDBACK_ADMIN_COLUMNS =
  "id,name,email,rating,show_label,tags,heard_from,message,is_reviewed,created_at";

function applyPaymentFeeRealtimeChange(prev, payload) {
  if (payload.eventType === "DELETE") {
    return prev.filter((item) => item.payment_id !== payload.old?.payment_id);
  }
  const row = payload.new;
  if (!row?.payment_id) return prev;
  return [row, ...prev.filter((item) => item.payment_id !== row.payment_id)];
}

function applyFeedbackRealtimeChange(prev, payload) {
  if (payload.eventType === "DELETE") {
    return prev.filter((item) => item.id !== payload.old?.id);
  }
  const row = payload.new;
  if (!row?.id) return prev;
  return [row, ...prev.filter((item) => item.id !== row.id)].sort((a, b) =>
    String(b.created_at || "").localeCompare(String(a.created_at || ""))
  );
}

function sortShowsList(shows) {
  return [...shows].sort((a, b) => `${a.show_date} ${a.show_time}`.localeCompare(`${b.show_date} ${b.show_time}`));
}

function applyShowRealtimeChange(prev, payload) {
  if (payload.eventType === "DELETE") {
    return prev.filter((item) => item.id !== payload.old?.id);
  }
  const row = payload.new;
  if (!row?.id) return prev;
  return sortShowsList([row, ...prev.filter((item) => item.id !== row.id)]);
}

function applySeatBlockRealtimeChange(prev, payload) {
  if (payload.eventType === "DELETE") {
    if (!payload.old?.seat) return prev;
    const oldKey = makeBlockKey(payload.old);
    return prev.filter((item) => makeBlockKey(item) !== oldKey);
  }
  const row = payload.new;
  if (!row?.seat) return prev;
  const key = makeBlockKey(row);
  if (prev.some((item) => makeBlockKey(item) === key)) {
    return prev.map((item) => (makeBlockKey(item) === key ? row : item));
  }
  return [row, ...prev];
}

function mergeSeatBlockRows(prev, updatedRows) {
  if (!updatedRows?.length) return prev;
  const byKey = new Map(updatedRows.map((row) => [makeBlockKey(row), row]));
  const untouched = prev.filter((row) => !byKey.has(makeBlockKey(row)));
  return [...updatedRows, ...untouched];
}

function getActiveHeldSeatSet(pendingHolds, slotKey) {
  const nowTimestamp = Date.now();
  return new Set(
    (pendingHolds || [])
      .filter(
        (hold) =>
          makeShowSlotKey(hold) === slotKey &&
          (!hold.reservation_expires_at || new Date(hold.reservation_expires_at).getTime() > nowTimestamp)
      )
      .map((hold) => hold.seat)
  );
}

export default function AdminDashboard({ user, scannerAccess, onRefreshScannerAccess }) {
  const [allBookings, setAllBookings] = useState([]);
  const [pendingHolds, setPendingHolds] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [bookingShowFilter, setBookingShowFilter] = useState("all");
  const [bookingPage, setBookingPage] = useState(1);
  const [activeSection, setActiveSection] = useState("overview");
  const [loadingData, setLoadingData] = useState(true);
  const [ticketPrice, setTicketPrice] = useState("");
  const [savingPrice, setSavingPrice] = useState(false);
  const [seatBlocks, setSeatBlocks] = useState([]);
  const [showSchedules, setShowSchedules] = useState([]);
  const [temporaryScanners, setTemporaryScanners] = useState([]);
  const [paymentFees, setPaymentFees] = useState([]);
  const [syncingFees, setSyncingFees] = useState(false);
  const [feeSyncMessage, setFeeSyncMessage] = useState(null);
  const [feedbacks, setFeedbacks] = useState([]);
  const [scannerClockMs, setScannerClockMs] = useState(() => Date.now());
  const [editingShowId, setEditingShowId] = useState(null);
  const [savingShow, setSavingShow] = useState(false);
  const [showForm, setShowForm] = useState({
    movie_title: "",
    theater_name: "",
    show_date: "",
    show_time: "",
    format: "2D • Digital",
    booking_opens_at: "",
    booking_closes_at: "",
  });
  const [selectedMapShowKey, setSelectedMapShowKey] = useState("");
  const [mapActionMode, setMapActionMode] = useState("block");
  const [mapSelectedSeats, setMapSelectedSeats] = useState([]);
  const [mapQuickInput, setMapQuickInput] = useState("");
  const [mapBlockReference, setMapBlockReference] = useState("");
  const [mapVipName, setMapVipName] = useState("");
  const [mapVipNotes, setMapVipNotes] = useState("");
  const [blockListShowFilter, setBlockListShowFilter] = useState("all");
  const [blockListFilter, setBlockListFilter] = useState("all");
  const [blockListSearch, setBlockListSearch] = useState("");
  const [selectedListBlockKeys, setSelectedListBlockKeys] = useState([]);
  const [bulkUnblocking, setBulkUnblocking] = useState(false);
  const [editingRefBlockKey, setEditingRefBlockKey] = useState(null);
  const [editBlockReference, setEditBlockReference] = useState("");
  const [savingRef, setSavingRef] = useState(false);
  const [assigningBlockKey, setAssigningBlockKey] = useState(null);
  const [assignVipName, setAssignVipName] = useState("");
  const [assignVipNotes, setAssignVipNotes] = useState("");
  const [savingAssignVip, setSavingAssignVip] = useState(false);
  const [savingBlock, setSavingBlock] = useState(false);
  const [releasingBlockKey, setReleasingBlockKey] = useState(null);
  const [cashCustomerName, setCashCustomerName] = useState("");
  const [cashCustomerEmail, setCashCustomerEmail] = useState("");
  const [cashCollected, setCashCollected] = useState(false);
  const [creatingCashBooking, setCreatingCashBooking] = useState(false);
  const [resendingCashBooking, setResendingCashBooking] = useState(null);

  const isAdmin = user?.app_metadata?.role === "admin";
  const isTempScanner = Boolean(
    user &&
    !isAdmin &&
    scannerAccess?.userId === user.id &&
    scannerAccess?.isScanner
  );

  useEffect(() => {
    if (!isAdmin && !isTempScanner) return undefined;
    const timer = window.setInterval(() => setScannerClockMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [isAdmin, isTempScanner]);

  useEffect(() => {
    if (!isTempScanner || typeof onRefreshScannerAccess !== "function") return undefined;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void onRefreshScannerAccess(true);
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [isTempScanner, onRefreshScannerAccess]);

  useEffect(() => {
    if (!isAdmin) return;

    const fetchAllBookings = async () => {
      setLoadingData(true);
      const [{ data, error }, { data: holds }] = await Promise.all([
        supabase
          .from("bookings")
          .select(BOOKING_ADMIN_COLUMNS)
          .eq("status", "confirmed")
          .order("created_at", { ascending: false }),
        supabase
          .from("bookings")
          .select(HOLD_ADMIN_COLUMNS)
          .eq("status", "pending")
          .gt("reservation_expires_at", new Date().toISOString()),
      ]);

      if (!error && data) {
        setAllBookings(data);
      }
      if (holds) {
        setPendingHolds(holds);
      }
      setLoadingData(false);
    };

    const fetchAdminControls = async () => {
      const [
        { data: pricing },
        { data: blocks },
        { data: shows },
        { data: scanners },
        { data: fees },
        { data: feedbackRows },
      ] = await Promise.all([
        supabase.from("ticket_pricing").select("price_paise").eq("singleton", true).maybeSingle(),
        supabase.from("seat_blocks").select(SEAT_BLOCK_ADMIN_COLUMNS).order("created_at", { ascending: false }),
        supabase.from("shows").select(SHOW_ADMIN_COLUMNS).order("show_date").order("show_time"),
        supabase.from("temporary_scanners").select(SCANNER_ADMIN_COLUMNS).order("created_at", { ascending: false }),
        supabase.from("payment_fees").select(PAYMENT_FEE_ADMIN_COLUMNS),
        supabase.from("feedbacks").select(FEEDBACK_ADMIN_COLUMNS).order("created_at", { ascending: false }),
      ]);
      if (pricing) setTicketPrice((Number(pricing.price_paise) / 100).toString());
      if (blocks) setSeatBlocks(blocks);
      if (shows) setShowSchedules(shows);
      if (scanners) setTemporaryScanners(scanners);
      if (fees) setPaymentFees(fees);
      if (feedbackRows) setFeedbacks(feedbackRows);
    };

    fetchAllBookings();
    fetchAdminControls();

    const controlsChannel = supabase
      .channel("admin-live-show-controls")
      .on("postgres_changes", { event: "*", schema: "public", table: "shows" }, (payload) => {
        setShowSchedules((prev) => applyShowRealtimeChange(prev, payload));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "ticket_pricing" }, (payload) => {
        if (payload.new?.price_paise != null) {
          setTicketPrice((Number(payload.new.price_paise) / 100).toString());
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "seat_blocks" }, (payload) => {
        setSeatBlocks((prev) => applySeatBlockRealtimeChange(prev, payload));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "temporary_scanners" }, (payload) => {
        setTemporaryScanners((prev) => applyScannerRealtimeChange(prev, payload));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "payment_fees" }, (payload) => {
        setPaymentFees((prev) => applyPaymentFeeRealtimeChange(prev, payload));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "feedbacks" }, (payload) => {
        setFeedbacks((prev) => applyFeedbackRealtimeChange(prev, payload));
      })
      .subscribe();

    const channel = supabase
      .channel("admin-live-bookings")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bookings" },
        (payload) => {
          if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
            if (payload.new.status === "confirmed") {
              setAllBookings((prev) => [payload.new, ...prev.filter((booking) => booking.id !== payload.new.id)]);
              setPendingHolds((prev) => prev.filter((hold) => hold.id !== payload.new.id));
            } else if (payload.new.status === "pending") {
              setAllBookings((prev) => prev.filter((booking) => booking.id !== payload.new.id));
              setPendingHolds((prev) => [payload.new, ...prev.filter((hold) => hold.id !== payload.new.id)]);
            } else {
              setAllBookings((prev) => prev.filter((booking) => booking.id !== payload.new.id));
              setPendingHolds((prev) => prev.filter((hold) => hold.id !== payload.new.id));
            }
          } else if (payload.eventType === "DELETE") {
            setAllBookings((prev) => prev.filter((b) => b.id !== payload.old.id));
            setPendingHolds((prev) => prev.filter((hold) => hold.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(controlsChannel);
    };
  }, [isAdmin]);

  const resetShowForm = () => {
    setEditingShowId(null);
    setShowForm({
      movie_title: "",
      theater_name: "",
      show_date: "",
      show_time: "",
      format: "2D • Digital",
      booking_opens_at: "",
      booking_closes_at: "",
    });
  };

  const editShow = (show) => {
    setEditingShowId(show.id);
    setShowForm({
      movie_title: show.movie_title,
      theater_name: show.theater_name,
      show_date: show.show_date,
      show_time: toTimeInputValue(show.show_time),
      format: show.format || "2D • Digital",
      booking_opens_at: dateTimeInputValue(show.booking_opens_at),
      booking_closes_at: dateTimeInputValue(show.booking_closes_at),
    });
    document.getElementById("show-schedule-manager")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const saveShow = async (event) => {
    event.preventDefault();
    const opensAt = dateTimeInputToIso(showForm.booking_opens_at);
    const closesAt = dateTimeInputToIso(showForm.booking_closes_at);
    if (opensAt && closesAt && new Date(opensAt) >= new Date(closesAt)) {
      alert("The booking stop time must be after the booking start time.");
      return;
    }
    setSavingShow(true);
    const payload = {
      movie_title: showForm.movie_title,
      theater_name: showForm.theater_name,
      show_date: showForm.show_date,
      show_time: formatShowTime(showForm.show_time.trim()),
      format: showForm.format.trim() || "2D • Digital",
      booking_opens_at: opensAt,
      booking_closes_at: closesAt,
      updated_at: new Date().toISOString(),
      created_by: user.id,
    };
    const query = editingShowId
      ? supabase.from("shows").update(payload).eq("id", editingShowId)
      : supabase.from("shows").insert(payload);
    const { data, error } = await query.select().single();
    setSavingShow(false);
    if (error) {
      alert(error.code === "23505" ? "That movie already has a show at this theatre, date, and time." : `Could not save show: ${error.message}`);
      return;
    }
    setShowSchedules((current) => {
      const next = current.filter((show) => show.id !== data.id);
      return [...next, data].sort((a, b) => `${a.show_date} ${a.show_time}`.localeCompare(`${b.show_date} ${b.show_time}`));
    });
    resetShowForm();
  };

  const setShowActive = async (show, isActive) => {
    const { data, error } = await supabase.from("shows").update({ is_active: isActive, updated_at: new Date().toISOString() }).eq("id", show.id).select().single();
    if (error) {
      alert(`Could not update show: ${error.message}`);
      return;
    }
    setShowSchedules((current) => current.map((item) => item.id === show.id ? data : item));
  };

  const handleValidTicketScan = useCallback((data) => {
    if (data?.booking_id) {
      setAllBookings((prev) =>
        prev.map((row) =>
          row.booking_id === data.booking_id && !row.scanned_at
            ? { ...row, scanned_at: data.scanned_at || new Date().toISOString() }
            : row
        )
      );
    }
  }, []);

  const activeTemporaryScannerCount = useMemo(
    () => temporaryScanners.filter((item) => getScannerGrantStatus(item, scannerClockMs) === "active").length,
    [temporaryScanners, scannerClockMs]
  );

  const unreadFeedbackCount = useMemo(
    () => feedbacks.filter((item) => !item.is_reviewed).length,
    [feedbacks]
  );

  const paymentFeeById = useMemo(
    () => new Map(paymentFees.map((fee) => [String(fee.payment_id), fee])),
    [paymentFees]
  );

  const syncRazorpayFees = async () => {
    setSyncingFees(true);
    setFeeSyncMessage(null);
    const { data, error } = await supabase.functions.invoke("sync-razorpay-fees", {
      body: { force: false },
    });
    setSyncingFees(false);
    if (error || data?.error) {
      setFeeSyncMessage({
        type: "error",
        text: data?.error || (await getFunctionErrorMessage(error, "Could not sync Razorpay fees.")),
      });
      return;
    }

    if (Array.isArray(data?.rows) && data.rows.length > 0) {
      setPaymentFees((prev) => {
        const byId = new Map(prev.map((row) => [String(row.payment_id), row]));
        for (const row of data.rows) byId.set(String(row.payment_id), row);
        return Array.from(byId.values());
      });
    }

    const parts = [];
    if (data?.synced > 0) parts.push(`Synced ${data.synced} exact fee${data.synced === 1 ? "" : "s"} from Razorpay.`);
    else if (data?.totalPayments > 0 && data?.remaining === 0) parts.push("All Razorpay payment fees are already synced.");
    else parts.push("No new Razorpay payments to sync.");
    if (data?.pendingFees > 0) parts.push(`${data.pendingFees} still pending in Razorpay.`);
    if (data?.failed > 0) parts.push(`${data.failed} failed to fetch.`);

    setFeeSyncMessage({
      type: data?.failed > 0 ? "error" : "success",
      text: parts.join(" "),
    });
  };

  const saveTicketPrice = async (event) => {
    event.preventDefault();
    const pricePaise = Math.round(Number(ticketPrice) * 100);
    if (!Number.isSafeInteger(pricePaise) || pricePaise < 100 || pricePaise > 10000000) {
      alert("Enter a ticket price between ₹1 and ₹100,000.");
      return;
    }
    setSavingPrice(true);
    const { error } = await supabase.from("ticket_pricing").update({
      price_paise: pricePaise,
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    }).eq("singleton", true).select("price_paise").single();
    setSavingPrice(false);
    if (error) alert(`Could not save ticket price: ${error.message}`);
    else setTicketPrice((pricePaise / 100).toString());
  };

  const refreshSeatBlocks = async () => {
    const { data, error } = await supabase
      .from("seat_blocks")
      .select(SEAT_BLOCK_ADMIN_COLUMNS)
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Could not refresh manually blocked seats", error);
      return null;
    }
    setSeatBlocks(data || []);
    return data || [];
  };

  const blockSeatsForShow = async ({
    movieTitle,
    theaterName,
    showDate,
    showTime,
    rawSeats,
    blockType: targetType = "manual",
    vipName = "",
    vipNotes = "",
    blockReference = "",
  }) => {
    const trimmedReference = blockReference.trim();
    if (trimmedReference.length > 160) {
      alert("Reference must be 160 characters or fewer.");
      return { ok: false };
    }
    const { seats, invalidSeats } = parseSeatList(rawSeats);
    if (invalidSeats.length > 0 || seats.length === 0) {
      alert(
        invalidSeats.length
          ? `Invalid auditorium seat(s): ${invalidSeats.join(", ")}. Rows A–C have 1–12; rows D–H have 1–10.`
          : "Enter one or more seat labels, such as A1 or D1, D2."
      );
      return { ok: false };
    }

    const trimmedVipName = vipName.trim();
    const trimmedVipNotes = vipNotes.trim();
    if (targetType === "vip") {
      if (!trimmedVipName || trimmedVipName.length > 120) {
        alert("Enter a VIP guest name between 1 and 120 characters.");
        return { ok: false };
      }
      if (trimmedVipNotes.length > 200) {
        alert("VIP notes must be 200 characters or fewer.");
        return { ok: false };
      }
    }

    const slotKey = makeShowSlotKey({
      movie_title: movieTitle,
      theater_name: theaterName,
      show_date: showDate,
      show_time: showTime,
    });
    const soldSet = new Set(
      allBookings
        .filter((booking) => makeShowSlotKey(booking) === slotKey)
        .map((booking) => booking.seat)
    );
    const soldConflicts = seats.filter((seat) => soldSet.has(seat));
    if (soldConflicts.length > 0) {
      alert(`Seat(s) ${soldConflicts.join(", ")} are already sold for this show.`);
      return { ok: false };
    }

    const existingForShow = new Map(
      seatBlocks
        .filter((block) => makeShowSlotKey(block) === slotKey)
        .map((block) => [block.seat, block])
    );

    if (targetType === "manual") {
      const alreadyBlocked = seats.filter((seat) => existingForShow.has(seat));
      if (alreadyBlocked.length > 0) {
        alert(`Seat(s) ${alreadyBlocked.join(", ")} are already blocked for this show.`);
        return { ok: false };
      }
    } else {
      const vipConflicts = seats
        .map((seat) => existingForShow.get(seat))
        .filter((block) => block && block.block_type === "vip");
      if (vipConflicts.length > 0) {
        alert(
          `Already assigned to a VIP: ${vipConflicts.map((b) => `${b.seat} (${b.vip_name})`).join(", ")}. Edit or release them in VIP list first.`
        );
        return { ok: false };
      }
    }

    const seatsToPromote = targetType === "vip"
      ? seats.filter((seat) => existingForShow.get(seat)?.block_type === "manual")
      : [];
    const seatsToInsert = seats.filter((seat) => !existingForShow.has(seat));

    const mutatingRows = [];
    if (seatsToInsert.length > 0) {
      const insertRows = seatsToInsert.map((seat) => ({
        movie_title: movieTitle,
        theater_name: theaterName,
        show_date: showDate,
        show_time: showTime,
        seat,
        blocked_by: user.id,
        block_type: targetType,
        vip_name: targetType === "vip" ? trimmedVipName : null,
        vip_notes: targetType === "vip" ? (trimmedVipNotes || null) : null,
        block_reference: trimmedReference || null,
      }));
      const { data: insertedData, error: insertError } = await supabase
        .from("seat_blocks")
        .insert(insertRows)
        .select(SEAT_BLOCK_ADMIN_COLUMNS);
      if (insertError) {
        if (insertError.code === "23505" && insertError.message.includes("seat_blocks_pkey")) {
          await refreshSeatBlocks();
          alert("One or more seats were already blocked. The blocked seats list has been refreshed.");
          return { ok: false };
        }
        alert(insertError.message.includes("SEAT_UNAVAILABLE")
          ? "One or more selected seats are already sold or held by a customer."
          : `Could not block seat(s): ${insertError.message}`);
        return { ok: false };
      }
      if (insertedData?.length) mutatingRows.push(...insertedData);
    }

    if (seatsToPromote.length > 0) {
      const { data: promotedData, error: promoteError } = await supabase
        .from("seat_blocks")
        .update({
          block_type: "vip",
          vip_name: trimmedVipName,
          vip_notes: trimmedVipNotes || null,
          checked_in_at: null,
          checked_in_by: null,
        })
        .eq("movie_title", movieTitle)
        .eq("theater_name", theaterName)
        .eq("show_date", showDate)
        .eq("show_time", showTime)
        .in("seat", seatsToPromote)
        .select(SEAT_BLOCK_ADMIN_COLUMNS);
      if (promoteError) {
        alert(`Could not assign manually blocked seat(s) to VIP: ${promoteError.message}`);
        await refreshSeatBlocks();
        return { ok: false };
      }
      if (promotedData?.length) mutatingRows.push(...promotedData);
    }

    if (mutatingRows.length > 0) {
      setSeatBlocks((prev) => mergeSeatBlockRows(prev, mutatingRows));
    } else {
      await refreshSeatBlocks();
    }
    return { ok: true, seats };
  };

  const bulkUnblockBlockRows = async (rowsToRemove) => {
    if (!rowsToRemove?.length) return false;
    const vipCount = rowsToRemove.filter((row) => row.block_type === "vip").length;
    if (rowsToRemove.length > 1 || vipCount > 0) {
      const vipNote = vipCount > 0 ? ` (includes ${vipCount} VIP seat${vipCount === 1 ? "" : "s"})` : "";
      if (!window.confirm(`Unblock ${rowsToRemove.length} seat${rowsToRemove.length === 1 ? "" : "s"}${vipNote}? They will become available for booking.`)) {
        return false;
      }
    }

    const byShow = new Map();
    for (const row of rowsToRemove) {
      const slotKey = makeShowSlotKey(row);
      let group = byShow.get(slotKey);
      if (!group) {
        group = {
          movie_title: row.movie_title,
          theater_name: row.theater_name,
          show_date: row.show_date,
          show_time: row.show_time,
          seats: [],
        };
        byShow.set(slotKey, group);
      }
      group.seats.push(row.seat);
    }

    for (const group of byShow.values()) {
      const { error } = await supabase
        .from("seat_blocks")
        .delete()
        .eq("movie_title", group.movie_title)
        .eq("theater_name", group.theater_name)
        .eq("show_date", group.show_date)
        .eq("show_time", group.show_time)
        .in("seat", group.seats);
      if (error) {
        alert(`Could not unblock seat(s): ${error.message}`);
        await refreshSeatBlocks();
        return false;
      }
    }

    const removedKeys = new Set(rowsToRemove.map(makeBlockKey));
    setSelectedListBlockKeys((prev) => prev.filter((key) => !removedKeys.has(key)));
    setSeatBlocks((prev) => prev.filter((row) => !removedKeys.has(makeBlockKey(row))));
    return true;
  };

  const startAssigningVip = (block) => {
    setAssigningBlockKey(makeBlockKey(block));
    setAssignVipName(block.vip_name || "");
    setAssignVipNotes(block.vip_notes || "");
  };

  const saveAssignVip = async (block) => {
    const trimmedName = assignVipName.trim();
    const trimmedNotes = assignVipNotes.trim();
    if (!trimmedName || trimmedName.length > 120) {
      alert("Enter a VIP guest name between 1 and 120 characters.");
      return;
    }
    if (trimmedNotes.length > 200) {
      alert("VIP notes must be 200 characters or fewer.");
      return;
    }
    setSavingAssignVip(true);
    const { data: updatedRow, error } = await supabase
      .from("seat_blocks")
      .update({
        block_type: "vip",
        vip_name: trimmedName,
        vip_notes: trimmedNotes || null,
      })
      .eq("movie_title", block.movie_title)
      .eq("theater_name", block.theater_name)
      .eq("show_date", block.show_date)
      .eq("show_time", block.show_time)
      .eq("seat", block.seat)
      .select(SEAT_BLOCK_ADMIN_COLUMNS)
      .maybeSingle();
    setSavingAssignVip(false);
    if (error) {
      alert(`Could not assign VIP to seat ${block.seat}: ${error.message}`);
      return;
    }
    setAssigningBlockKey(null);
    if (updatedRow) setSeatBlocks((prev) => mergeSeatBlockRows(prev, [updatedRow]));
  };

  const removeSeatBlock = async (block) => {
    const blockKey = `${block.movie_title}|${block.theater_name}|${block.show_date}|${block.show_time}|${block.seat}`;
    setReleasingBlockKey(blockKey);
    const { data, error } = await supabase.from("seat_blocks").delete()
      .eq("movie_title", block.movie_title)
      .eq("theater_name", block.theater_name)
      .eq("show_date", block.show_date)
      .eq("show_time", block.show_time)
      .eq("seat", block.seat)
      .select("seat")
      .maybeSingle();
    setReleasingBlockKey(null);
    if (error) {
      alert(`Could not unblock seat ${block.seat}: ${error.message}`);
      return;
    }
    if (!data) {
      alert(`Seat ${block.seat} was not unblocked. Refresh the admin page and confirm your account still has admin access.`);
      await refreshSeatBlocks();
      return;
    }
    setSeatBlocks((prev) => prev.filter((item) => makeBlockKey(item) !== blockKey));
  };

  const handleDeleteBooking = async (bookingId, seatLabels, customerName) => {
    const labelText = Array.isArray(seatLabels) ? seatLabels.join(", ") : seatLabels;
    if (!window.confirm(`Cancel entire booking (${labelText}) for ${customerName || "guest"}?`)) return;
    const { error } = await supabase.from("bookings").delete().eq("booking_id", bookingId);
    if (error) {
      alert("Error cancelling booking: " + error.message);
    } else {
      setAllBookings((prev) => prev.filter((b) => b.booking_id !== bookingId));
    }
  };

  const handleDeleteSingleSeat = async (rowId, seatLabel) => {
    if (!window.confirm(`Cancel and release seat ${seatLabel}?`)) return;
    const { error } = await supabase.from("bookings").delete().eq("id", rowId);
    if (error) {
      alert("Error cancelling seat: " + error.message);
    } else {
      setAllBookings((prev) => prev.filter((b) => b.id !== rowId));
    }
  };

  const resendCashTicket = async (bookingId) => {
    setResendingCashBooking(bookingId);
    const { data, error } = await supabase.functions.invoke("admin-cash-booking", { body: { action: "resend", bookingId } });
    setResendingCashBooking(null);
    if (error || !data?.emailSent) alert(data?.error || await getFunctionErrorMessage(error, "Could not resend the ticket email."));
    else alert("Ticket email sent again.");
  };

  const handleExportCSV = () => {
    const headers = [
      "Booking ID",
      "Attendee Name",
      "Members",
      "Email",
      "Theater",
      "Date",
      "Showtime",
      "Seats",
      "Payment Method",
      "Payment ID",
      "Gross Amount (INR)",
      "Razorpay Fee (INR)",
      "Razorpay GST (INR)",
      "Net Amount (INR)",
    ];
    const groupedOrders = groupBookingsByOrder(allBookings);
    const rows = groupedOrders.map((order) => {
      const isCash = order.paymentMethod === "cash";
      const feeRow = !isCash && order.paymentId ? paymentFeeById.get(order.paymentId) : null;
      const feePaise = isCash
        ? 0
        : feeRow
          ? Math.round(Number(feeRow.fee_paise || 0))
          : order.memberCount * DEFAULT_ESTIMATED_FEE_PER_SEAT_PAISE;
      const taxPaise = feeRow ? Math.round(Number(feeRow.tax_paise || 0)) : 0;
      const netPaise = Math.max(0, order.totalPaise - feePaise);
      return [
        order.bookingId,
        `"${order.customerName || ""}"`,
        order.memberCount,
        order.customerEmail || "",
        `"${order.theaterName || ""}"`,
        order.showDate,
        order.showTime,
        `"${order.seatLabels.join(", ")}"`,
        isCash ? "cash" : "razorpay",
        order.paymentId || "",
        (order.totalPaise / 100).toFixed(2),
        (feePaise / 100).toFixed(2),
        feeRow ? (taxPaise / 100).toFixed(2) : "",
        (netPaise / 100).toFixed(2),
      ];
    });
    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `Code_Bookings_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const vipBlocks = useMemo(() => seatBlocks.filter((block) => block.block_type === "vip"), [seatBlocks]);
  const generalManualBlocks = useMemo(() => seatBlocks.filter((block) => block.block_type !== "vip"), [seatBlocks]);
  const vipGroups = useMemo(() => groupVipBlocks(seatBlocks), [seatBlocks]);
  const vipCheckedInCount = useMemo(() => vipBlocks.filter((block) => Boolean(block.checked_in_at)).length, [vipBlocks]);

  const revenueSummary = useMemo(
    () => summarizeRevenueByShow(allBookings, showSchedules, paymentFees),
    [allBookings, showSchedules, paymentFees]
  );

  const showCapacityOverview = useMemo(() => {
    const activeShowsList = showSchedules.filter((show) => show.is_active);
    const targetShows = activeShowsList.length ? activeShowsList : showSchedules;
    const revenueBySlot = new Map(revenueSummary.shows.map((item) => [item.key, item]));
    return targetShows.map((show) => {
      const slotKey = makeShowSlotKey(show);
      const rev = revenueBySlot.get(slotKey);
      const soldCount = rev?.soldCount || 0;
      const blocksForShow = seatBlocks.filter((block) => makeShowSlotKey(block) === slotKey);
      const vipCount = blocksForShow.filter((block) => block.block_type === "vip").length;
      const generalCount = blocksForShow.length - vipCount;
      const totalBlocked = blocksForShow.length;
      const leftCount = Math.max(0, 86 - soldCount - totalBlocked);
      return {
        id: show.id,
        movieTitle: show.movie_title,
        theaterName: show.theater_name,
        showDate: show.show_date,
        showTime: show.show_time,
        soldCount,
        totalPaise: rev?.totalPaise || 0,
        onlinePaise: rev?.onlinePaise || 0,
        cashPaise: rev?.cashPaise || 0,
        totalBlocked,
        vipCount,
        generalCount,
        leftCount,
      };
    });
  }, [showSchedules, seatBlocks, revenueSummary]);

  const seatMapShowOptions = useMemo(() => {
    const map = new Map();
    const sorted = [...showSchedules].sort((a, b) => {
      if (Boolean(a.is_active) !== Boolean(b.is_active)) return a.is_active ? -1 : 1;
      return `${a.show_date} ${a.show_time}`.localeCompare(`${b.show_date} ${b.show_time}`);
    });
    for (const show of sorted) {
      const key = makeShowSlotKey(show);
      if (!map.has(key)) {
        map.set(key, {
          key,
          label: formatShowSlot(show),
          movie_title: show.movie_title,
          theater_name: show.theater_name,
          show_date: show.show_date,
          show_time: show.show_time,
          isActive: Boolean(show.is_active),
        });
      }
    }
    for (const block of seatBlocks) {
      const key = makeShowSlotKey(block);
      if (!map.has(key)) {
        map.set(key, {
          key,
          label: formatShowSlot(block),
          movie_title: block.movie_title,
          theater_name: block.theater_name,
          show_date: block.show_date,
          show_time: block.show_time,
          isActive: false,
        });
      }
    }
    return Array.from(map.values());
  }, [showSchedules, seatBlocks]);

  const effectiveMapShowKey = useMemo(() => {
    if (selectedMapShowKey && seatMapShowOptions.some((opt) => opt.key === selectedMapShowKey)) {
      return selectedMapShowKey;
    }
    return seatMapShowOptions[0]?.key || "";
  }, [selectedMapShowKey, seatMapShowOptions]);

  const mapDiagnostics = useMemo(
    () => getSeatInputDiagnostics(mapSelectedSeats, effectiveMapShowKey, allBookings, seatBlocks),
    [mapSelectedSeats, effectiveMapShowKey, allBookings, seatBlocks]
  );

  const mapAvailableSelectedSeats = useMemo(() => {
    if (!effectiveMapShowKey) return [];
    const blockedSet = new Set(
      seatBlocks.filter((b) => makeShowSlotKey(b) === effectiveMapShowKey).map((b) => b.seat)
    );
    const soldSet = new Set(mapDiagnostics.soldSeats);
    return mapSelectedSeats.filter((seat) => !blockedSet.has(seat) && !soldSet.has(seat));
  }, [effectiveMapShowKey, mapSelectedSeats, seatBlocks, mapDiagnostics.soldSeats]);

  const mapVipAssignableSeats = useMemo(() => {
    if (!effectiveMapShowKey) return [];
    const vipSet = new Set(
      seatBlocks
        .filter((b) => makeShowSlotKey(b) === effectiveMapShowKey && b.block_type === "vip")
        .map((b) => b.seat)
    );
    const soldSet = new Set(mapDiagnostics.soldSeats);
    return mapSelectedSeats.filter((seat) => !vipSet.has(seat) && !soldSet.has(seat));
  }, [effectiveMapShowKey, mapSelectedSeats, seatBlocks, mapDiagnostics.soldSeats]);

  const mapBlockedSelectedRows = useMemo(() => {
    if (!effectiveMapShowKey || !mapSelectedSeats.length) return [];
    const selectedSet = new Set(mapSelectedSeats);
    return seatBlocks.filter(
      (block) => makeShowSlotKey(block) === effectiveMapShowKey && selectedSet.has(block.seat)
    );
  }, [effectiveMapShowKey, mapSelectedSeats, seatBlocks]);

  const blockShowFilterOptions = useMemo(() => {
    const map = new Map();
    for (const block of seatBlocks) {
      const key = makeShowSlotKey(block);
      if (!map.has(key)) {
        map.set(key, { key, label: formatShowSlot(block), count: 0 });
      }
      map.get(key).count += 1;
    }
    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [seatBlocks]);

  const filteredSeatBlocks = useMemo(() => {
    const search = blockListSearch.trim().toLowerCase();
    const list = seatBlocks.filter((block) => {
      if (blockListShowFilter !== "all" && makeShowSlotKey(block) !== blockListShowFilter) return false;
      if (blockListFilter === "vip" && block.block_type !== "vip") return false;
      if (blockListFilter === "manual" && block.block_type === "vip") return false;
      if (!search) return true;
      return (
        (block.seat || "").toLowerCase().includes(search) ||
        (block.block_reference || "").toLowerCase().includes(search) ||
        (block.vip_name || "").toLowerCase().includes(search) ||
        (block.vip_notes || "").toLowerCase().includes(search) ||
        (block.movie_title || "").toLowerCase().includes(search)
      );
    });
    return [...list].sort((a, b) => {
      const showCmp = `${a.show_date} ${a.show_time}`.localeCompare(`${b.show_date} ${b.show_time}`);
      if (showCmp !== 0) return showCmp;
      return compareSeats(a.seat, b.seat);
    });
  }, [seatBlocks, blockListShowFilter, blockListFilter, blockListSearch]);

  const bookingOrders = useMemo(() => groupBookingsByOrder(allBookings), [allBookings]);

  const activeCashShow = useMemo(
    () => showSchedules.find((show) => show.is_active && makeShowSlotKey(show) === effectiveMapShowKey) || null,
    [showSchedules, effectiveMapShowKey]
  );

  const switchMapActionMode = (nextMode) => {
    setMapActionMode(nextMode);
    if (nextMode === "cash") {
      setMapSelectedSeats(mapAvailableSelectedSeats.slice(0, 10));
    }
  };

  const handleApplyMapQuickSeats = () => {
    const { seats, invalidSeats } = parseSeatList(mapQuickInput);
    if (invalidSeats.length > 0) {
      alert(`Invalid auditorium seat(s): ${invalidSeats.join(", ")}. Rows A–C have 1–12; rows D–H have 1–10.`);
      return;
    }
    if (!seats.length) return;
    if (mapActionMode === "cash") {
      const heldSeatSet = getActiveHeldSeatSet(pendingHolds, effectiveMapShowKey);
      const blockedSet = new Set(
        seatBlocks.filter((b) => makeShowSlotKey(b) === effectiveMapShowKey).map((b) => b.seat)
      );
      const soldSet = new Set(
        allBookings.filter((b) => makeShowSlotKey(b) === effectiveMapShowKey).map((b) => b.seat)
      );
      const freeSeats = seats.filter((s) => !soldSet.has(s) && !heldSeatSet.has(s) && !blockedSet.has(s));
      if (!freeSeats.length) {
        alert("None of those seats are available for cash booking.");
        return;
      }
      const next = sortSeats([...new Set([...mapAvailableSelectedSeats, ...freeSeats])]);
      if (next.length > 10) {
        alert("Cash bookings allow at most 10 seats per ticket.");
        return;
      }
      setMapSelectedSeats(next);
      setMapQuickInput("");
      return;
    }
    setMapSelectedSeats(sortSeats([...new Set([...mapSelectedSeats, ...seats])]));
    setMapQuickInput("");
  };

  const createCashBooking = async (event) => {
    event.preventDefault();
    if (!activeCashShow) {
      alert("Choose an active show on the seat map before creating a cash booking.");
      return;
    }
    const selectedSeats = mapAvailableSelectedSeats;
    if (!selectedSeats.length) {
      alert("Select 1 to 10 available seats on the map first.");
      return;
    }
    if (selectedSeats.length > 10) {
      alert("Cash bookings allow up to 10 seats per ticket.");
      return;
    }
    const cashSlotKey = makeShowSlotKey(activeCashShow);
    const heldSeatSet = getActiveHeldSeatSet(pendingHolds, cashSlotKey);
    const heldConflicts = selectedSeats.filter((seat) => heldSeatSet.has(seat));
    if (heldConflicts.length > 0) {
      alert(`Seat(s) currently held in online checkout: ${heldConflicts.join(", ")}.`);
      return;
    }
    if (!cashCollected) {
      alert("Confirm that cash has been collected before creating a ticket.");
      return;
    }

    const cashBookingId = crypto.randomUUID();
    setCreatingCashBooking(true);
    const { data, error } = await supabase.functions.invoke("admin-cash-booking", {
      body: {
        bookingId: cashBookingId,
        showId: activeCashShow.id,
        customerName: cashCustomerName.trim(),
        customerEmail: cashCustomerEmail.trim(),
        seats: selectedSeats,
        cashCollected: true,
      },
    });
    setCreatingCashBooking(false);
    if (error || data?.error) {
      alert(data?.error || await getFunctionErrorMessage(error, "Could not create the cash booking."));
      return;
    }
    setCashCustomerName("");
    setCashCustomerEmail("");
    setCashCollected(false);
    const bookedSet = new Set(selectedSeats);
    setMapSelectedSeats((prev) => prev.filter((seat) => !bookedSet.has(seat)));
    if (data.emailSent) alert(`Cash ticket created for ₹${Number(data.totalAmount).toFixed(2)} and emailed to the customer.`);
    else alert(`Cash booking saved for ₹${Number(data.totalAmount).toFixed(2)}, but the email did not send. Use “Resend ticket” in the bookings table.`);
    const { data: createdRows } = await supabase
      .from("bookings")
      .select(BOOKING_ADMIN_COLUMNS)
      .eq("booking_id", cashBookingId)
      .eq("status", "confirmed");
    if (createdRows?.length) {
      setAllBookings((prev) => {
        const createdIds = new Set(createdRows.map((row) => row.id));
        return [...createdRows, ...prev.filter((row) => !createdIds.has(row.id))];
      });
    }
  };

  const handleMapBlockAction = async (targetType) => {
    const targetShow = seatMapShowOptions.find((opt) => opt.key === effectiveMapShowKey);
    if (!targetShow) {
      alert("Select a show first.");
      return;
    }
    const targetSeats = targetType === "vip" ? mapVipAssignableSeats : mapAvailableSelectedSeats;
    if (!targetSeats.length) return;

    setSavingBlock(true);
    const result = await blockSeatsForShow({
      movieTitle: targetShow.movie_title,
      theaterName: targetShow.theater_name,
      showDate: targetShow.show_date,
      showTime: targetShow.show_time,
      rawSeats: targetSeats.join(","),
      blockType: targetType,
      vipName: mapVipName,
      vipNotes: mapVipNotes,
      blockReference: mapBlockReference,
    });
    setSavingBlock(false);
    if (result.ok) {
      const doneSet = new Set(targetSeats);
      setMapSelectedSeats((prev) => prev.filter((seat) => !doneSet.has(seat)));
      setMapBlockReference("");
      if (targetType === "vip") {
        setMapVipName("");
        setMapVipNotes("");
      }
    }
  };

  const updateSeatBlocksReference = async (targetRows, rawReference) => {
    if (!targetRows?.length) return false;
    const trimmedRef = rawReference.trim();
    if (trimmedRef.length > 160) {
      alert("Reference must be 160 characters or fewer.");
      return false;
    }

    setSavingRef(true);
    const grouped = new Map();
    for (const row of targetRows) {
      const slotKey = makeShowSlotKey(row);
      if (!grouped.has(slotKey)) {
        grouped.set(slotKey, { row, seats: [] });
      }
      grouped.get(slotKey).seats.push(row.seat);
    }

    const updatedRows = [];
    for (const { row, seats } of grouped.values()) {
      const { data: updated, error } = await supabase
        .from("seat_blocks")
        .update({ block_reference: trimmedRef || null })
        .eq("movie_title", row.movie_title)
        .eq("theater_name", row.theater_name)
        .eq("show_date", row.show_date)
        .eq("show_time", row.show_time)
        .in("seat", seats)
        .select(SEAT_BLOCK_ADMIN_COLUMNS);
      if (error) {
        setSavingRef(false);
        alert(`Could not save reference: ${error.message}`);
        return false;
      }
      if (updated?.length) updatedRows.push(...updated);
    }

    setSavingRef(false);
    if (updatedRows.length) {
      setSeatBlocks((prev) => mergeSeatBlockRows(prev, updatedRows));
    }
    return true;
  };

  const handleMapSaveReferenceForBlocked = async () => {
    if (!mapBlockedSelectedRows.length) return;
    const ok = await updateSeatBlocksReference(mapBlockedSelectedRows, mapBlockReference);
    if (ok) {
      const doneSet = new Set(mapBlockedSelectedRows.map((row) => row.seat));
      setMapSelectedSeats((prev) => prev.filter((seat) => !doneSet.has(seat)));
      setMapBlockReference("");
    }
  };

  const startEditingReference = (block) => {
    setAssigningBlockKey(null);
    setEditingRefBlockKey(makeBlockKey(block));
    setEditBlockReference(block.block_reference || "");
  };

  const saveEditReference = async (block) => {
    const ok = await updateSeatBlocksReference([block], editBlockReference);
    if (ok) {
      setEditingRefBlockKey(null);
      setEditBlockReference("");
    }
  };

  const handleBulkSetReference = async (targetRows) => {
    if (!targetRows.length) return;
    const promptValue = window.prompt(
      `Set reference ("blocked for") for ${targetRows.length} selected seat(s). Leave blank to clear:`,
      ""
    );
    if (promptValue === null) return;
    const ok = await updateSeatBlocksReference(targetRows, promptValue);
    if (ok) {
      setSelectedListBlockKeys([]);
    }
  };

  const handleMapUnblockSelected = async () => {
    if (!mapBlockedSelectedRows.length) return;
    setBulkUnblocking(true);
    const ok = await bulkUnblockBlockRows(mapBlockedSelectedRows);
    setBulkUnblocking(false);
    if (ok) {
      const removedSet = new Set(mapBlockedSelectedRows.map((row) => row.seat));
      setMapSelectedSeats((prev) => prev.filter((seat) => !removedSet.has(seat)));
    }
  };

  // Wait while verifying temporary scanner access for signed-in non-admin users.
  if (user && !isAdmin && (!scannerAccess?.checked || scannerAccess?.userId !== user.id)) {
    return <PageSkeleton />;
  }

  // Dedicated Ticket Scanner View for temporary super users (scan & validate only).
  if (isTempScanner) {
    const remainingText = scannerAccess.expiresAt
      ? formatRemainingTime(scannerAccess.expiresAt, scannerClockMs)
      : "";
    const isExpiringSoon =
      scannerAccess.expiresAt &&
      new Date(scannerAccess.expiresAt).getTime() - scannerClockMs < 30 * 60_000;

    return (
      <div className="min-h-screen bg-[#09090b] px-3 py-4 text-white sm:px-6 sm:py-7">
        <div className="mx-auto max-w-4xl space-y-5">
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:flex-row sm:items-center sm:p-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  <QrCode className="h-3 w-3" />
                  Temporary Scanner Access
                </span>
                {scannerAccess.label && (
                  <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-200">
                    {scannerAccess.label}
                  </span>
                )}
              </div>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                CinePass Ticket Scanner
              </h1>
              <p className="mt-1 text-xs text-zinc-400">
                Signed in as {user.email} · Access is limited strictly to scanning and validating tickets.
              </p>
            </div>

            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold transition hover:bg-zinc-800 cursor-pointer"
            >
              <LogOut className="h-4 w-4 text-rose-500" />
              Sign Out
            </button>
          </div>

          {scannerAccess.expiresAt && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs ${
                isExpiringSoon
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              }`}
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <Clock className="h-4 w-4 shrink-0" />
                Active until <strong>{formatScheduleTime(scannerAccess.expiresAt, true)}</strong>
                {remainingText ? ` · ${remainingText}` : ""}
              </span>
              <span className="text-[11px] opacity-80">
                Automatically reverts to a normal user after expiry.
              </span>
            </div>
          )}

          <TicketScannerPanel
            onAccessDenied={() => {
              if (typeof onRefreshScannerAccess === "function") {
                void onRefreshScannerAccess(true, true);
              }
            }}
          />
        </div>
      </div>
    );
  }

  // Dedicated Admin Login / Restricted Screen
  if (!user || !isAdmin) {
    const expiredNotice = Boolean(user && scannerAccess?.userId === user.id && scannerAccess?.expiredNotice);
    return (
      <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center px-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-md p-8 shadow-2xl">
          <div className="text-center mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-rose-600/15 border border-rose-500/30 text-rose-500 mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold">
              {expiredNotice ? "Temporary scanner access ended" : "Restricted area"}
            </h1>
            <p className="text-xs text-zinc-400 mt-1">
              {expiredNotice
                ? "Your temporary ticket-scanning window has expired or was revoked. Your account is now a normal user account again."
                : user
                  ? "This account is not authorized."
                  : "Sign in with your authorized Google account."}
            </p>
          </div>
          {user && <p className="text-center text-xs text-zinc-500">Signed in as {user.email}</p>}
          {expiredNotice && (
            <div className="mt-5 flex justify-center gap-3 text-xs">
              <Link to="/" className="rounded-lg border border-zinc-700 px-3.5 py-2 font-semibold text-zinc-200 hover:bg-zinc-800">
                Home
              </Link>
              <Link to="/bookings" className="rounded-lg bg-[#ff1736] px-3.5 py-2 font-semibold text-white hover:bg-[#d90024]">
                My Tickets
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Live Box-Office Stats
  const totalSeatsSold = revenueSummary.totals.soldCount;
  const totalRevenuePaise = revenueSummary.totals.totalPaise;
  const uniqueOrders = revenueSummary.totals.ordersCount;

  const filteredBookingOrders = bookingOrders.filter((order) => {
    if (
      bookingShowFilter !== "all" &&
      makeShowSlotKey({
        movie_title: order.movieTitle,
        theater_name: order.theaterName,
        show_date: order.showDate,
        show_time: order.showTime,
      }) !== bookingShowFilter
    ) {
      return false;
    }
    const term = searchTerm.toLowerCase();
    if (!term) return true;
    return (
      order.customerName?.toLowerCase().includes(term) ||
      order.bookingId?.toLowerCase().includes(term) ||
      order.customerEmail?.toLowerCase().includes(term) ||
      order.theaterName?.toLowerCase().includes(term) ||
      order.seatLabels.some((seat) => seat.toLowerCase().includes(term))
    );
  });
  const filteredSeatCount = filteredBookingOrders.reduce((sum, order) => sum + order.memberCount, 0);
  const filteredRevenuePaise = filteredBookingOrders.reduce((sum, order) => sum + order.totalPaise, 0);
  const bookingsPerPage = 10;
  const bookingPageCount = Math.max(1, Math.ceil(filteredBookingOrders.length / bookingsPerPage));
  const visibleBookingPage = Math.min(bookingPage, bookingPageCount);
  const paginatedBookings = filteredBookingOrders.slice((visibleBookingPage - 1) * bookingsPerPage, visibleBookingPage * bookingsPerPage);
  const selectedListKeySet = new Set(selectedListBlockKeys);
  const visibleSelectedBlockRows = filteredSeatBlocks.filter((block) => selectedListKeySet.has(makeBlockKey(block)));
  const allVisibleBlocksSelected =
    filteredSeatBlocks.length > 0 && visibleSelectedBlockRows.length === filteredSeatBlocks.length;

  return (
    <div className="min-h-screen bg-[#09090b] px-3 py-4 text-white sm:px-6 sm:py-7 print:min-h-0 print:bg-white print:p-0 print:text-black">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:flex-row sm:items-center sm:p-6 print:hidden">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#ff5368]">
              ● Live Box Office Feed
            </span>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
              CinePass Admin Dashboard
            </h1>
            <p className="mt-1 text-xs text-zinc-500">Manage bookings, VIP seats, shows, pricing and entry from one workspace.</p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <button
              type="button"
              onClick={handleExportCSV}
              className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold px-4 py-2 rounded-lg transition cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#ff5368]" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-semibold px-4 py-2 rounded-lg transition cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-rose-500" />
              Admin Sign Out
            </button>
          </div>
        </div>

        <nav aria-label="Admin sections" className="grid grid-cols-2 gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-2 sm:grid-cols-4 lg:grid-cols-8 print:hidden">
          {[
            ["overview", "Overview", LayoutDashboard],
            ["bookings", "Bookings", Ticket],
            ["vips", "VIP list", Crown],
            ["operations", "Seat & payments", Lock],
            ["shows", "Shows", CalendarDays],
            ["scanner", "Ticket scanner", QrCode],
            ["scanners", "Scanners", UserCheck],
            ["feedback", "Feedback", MessageSquare],
          ].map(([key, label, Icon]) => (
            <button key={key} type="button" onClick={() => setActiveSection(key)} aria-current={activeSection === key ? "page" : undefined} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold transition sm:text-sm ${activeSection === key ? "bg-[#ff1736] text-white shadow-lg shadow-red-950/30" : "text-zinc-400 hover:bg-zinc-800 hover:text-white"}`}>
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
              {key === "bookings" && <span className="rounded-full bg-black/20 px-2 py-0.5 text-[10px]">{totalSeatsSold}</span>}
              {key === "vips" && <span className="rounded-full bg-black/20 px-2 py-0.5 text-[10px]">{vipBlocks.length}</span>}
              {key === "scanners" && activeTemporaryScannerCount > 0 && <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-300">{activeTemporaryScannerCount}</span>}
              {key === "feedback" && unreadFeedbackCount > 0 && <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] text-amber-300">{unreadFeedbackCount}</span>}
            </button>
          ))}
        </nav>

        {/* KPI Cards */}
        {activeSection === "overview" && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span>Total Seats Sold</span>
              <Ticket className="w-4 h-4 text-rose-500" />
            </div>
            <p className="text-3xl font-black mt-2">{totalSeatsSold}</p>
            <p className="mt-2 text-[11px] text-zinc-500">Paid &amp; cash M-Tickets only</p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span>Net Revenue (After Fee)</span>
              <IndianRupee className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-3xl font-black text-emerald-400 mt-2">
              {formatInrFromPaise(revenueSummary.totals.netTotalPaise, { forceDecimals: true })}
            </p>
            <p className="mt-2 text-[11px] text-zinc-400">
              Gross {formatInrFromPaise(totalRevenuePaise)} · Fee -{formatInrFromPaise(revenueSummary.totals.razorpayFeePaise, { forceDecimals: true })}
              {revenueSummary.totals.hasEstimatedFees ? " (est.)" : ""}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Online net {formatInrFromPaise(revenueSummary.totals.netOnlinePaise, { forceDecimals: true })} · Cash {formatInrFromPaise(revenueSummary.totals.cashPaise)}
            </p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
            <div className="flex items-center justify-between text-zinc-400 text-xs">
              <span>Total M-Ticket Orders</span>
              <Users className="w-4 h-4 text-[#ff5368]" />
            </div>
            <p className="text-3xl font-black mt-2">{uniqueOrders}</p>
            <p className="mt-2 text-[11px] text-zinc-500">Confirmed customer orders</p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-zinc-400 text-xs">
                <span>Manually Blocked Seats</span>
                <Lock className="w-4 h-4 text-amber-300" />
              </div>
              <p className="text-3xl font-black mt-2">{seatBlocks.length}</p>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800 pt-2.5 text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-300">
                  <Crown className="h-3 w-3" />
                  {vipBlocks.length} VIP
                </span>
                <span className="text-zinc-400">{generalManualBlocks.length} other manual</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection("vips")}
                className="font-semibold text-[#ff5368] hover:underline cursor-pointer"
              >
                VIP list →
              </button>
            </div>
            {vipBlocks.length > 0 && (
              <p className="mt-1.5 text-[11px] text-zinc-400">
                {vipGroups.length} VIP {vipGroups.length === 1 ? "guest" : "guests"} · {vipCheckedInCount}/{vipBlocks.length} seats checked in
              </p>
            )}
          </div>
        </div>}

        {activeSection === "overview" && (
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Razorpay commission &amp; net payout</h2>
                <p className="mt-1 text-xs text-zinc-400">
                  {revenueSummary.totals.totalOnlinePaymentsCount === 0
                    ? "No online Razorpay payments recorded yet."
                    : revenueSummary.totals.hasEstimatedFees
                      ? `Exact fees synced for ${revenueSummary.totals.syncedPaymentsCount}/${revenueSummary.totals.totalOnlinePaymentsCount} Razorpay payments. Remaining tickets use ~₹4.50/ticket estimate until synced.`
                      : `Showing exact Razorpay commission (including GST) for all ${revenueSummary.totals.syncedPaymentsCount} online payments.`}
                </p>
              </div>
              <button
                type="button"
                disabled={syncingFees}
                onClick={syncRazorpayFees}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-[#ff5368] ${syncingFees ? "animate-spin" : ""}`} />
                {syncingFees ? "Syncing…" : "Sync exact Razorpay fees"}
              </button>
            </div>

            {feeSyncMessage && (
              <p
                role="status"
                className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
                  feeSyncMessage.type === "success"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                }`}
              >
                {feeSyncMessage.text}
              </p>
            )}

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-zinc-800 bg-black/50 p-4">
                <span className="text-[11px] text-zinc-500">Online Gross (Razorpay)</span>
                <p className="mt-1 text-xl font-black text-white">
                  {formatInrFromPaise(revenueSummary.totals.onlinePaise, { forceDecimals: true })}
                </p>
                <p className="mt-1 text-[11px] text-zinc-400">
                  {revenueSummary.totals.onlineSeats} {revenueSummary.totals.onlineSeats === 1 ? "seat" : "seats"} · {revenueSummary.totals.totalOnlinePaymentsCount} {revenueSummary.totals.totalOnlinePaymentsCount === 1 ? "payment" : "payments"}
                </p>
              </div>

              <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
                <span className="text-[11px] text-amber-300/90">
                  Razorpay Commission {revenueSummary.totals.hasEstimatedFees ? "(Incl. Est.)" : "(Exact)"}
                </span>
                <p className="mt-1 text-xl font-black text-amber-300">
                  -{formatInrFromPaise(revenueSummary.totals.razorpayFeePaise, { forceDecimals: true })}
                </p>
                <p className="mt-1 text-[11px] text-zinc-400">
                  {revenueSummary.totals.syncedPaymentsCount > 0
                    ? `Exact: ${formatInrFromPaise(revenueSummary.totals.razorpayExactFeePaise, { forceDecimals: true })} (GST ${formatInrFromPaise(revenueSummary.totals.razorpayTaxPaise, { forceDecimals: true })})`
                    : "Est. ₹4.50 per online ticket"}
                  {revenueSummary.totals.razorpayEstimatedFeePaise > 0 && revenueSummary.totals.syncedPaymentsCount > 0
                    ? ` + est. ${formatInrFromPaise(revenueSummary.totals.razorpayEstimatedFeePaise, { forceDecimals: true })}`
                    : ""}
                </p>
              </div>

              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                <span className="text-[11px] text-emerald-300/90">Net from Razorpay</span>
                <p className="mt-1 text-xl font-black text-emerald-300">
                  {formatInrFromPaise(revenueSummary.totals.netOnlinePaise, { forceDecimals: true })}
                </p>
                <p className="mt-1 text-[11px] text-zinc-400">Online gross minus commission</p>
              </div>

              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
                <span className="text-[11px] font-semibold text-emerald-200">Total Net You Get</span>
                <p className="mt-1 text-xl font-black text-emerald-300">
                  {formatInrFromPaise(revenueSummary.totals.netTotalPaise, { forceDecimals: true })}
                </p>
                <p className="mt-1 text-[11px] text-zinc-300">
                  Includes {formatInrFromPaise(revenueSummary.totals.cashPaise)} cash (₹0 fee)
                </p>
              </div>
            </div>
          </section>
        )}

        {activeSection === "overview" && (
          <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-4 sm:px-6">
              <div>
                <h2 className="text-base font-bold">Amount received by show</h2>
                <p className="mt-1 text-xs text-zinc-500">Gross collections, Razorpay commission deductions, and net payout per show.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-bold text-[#ff5368]">
                  Gross: {formatInrFromPaise(totalRevenuePaise)}
                </span>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300">
                  Net: {formatInrFromPaise(revenueSummary.totals.netTotalPaise, { forceDecimals: true })}
                </span>
              </div>
            </div>

            {revenueSummary.shows.length === 0 ? (
              <p className="px-4 py-6 text-xs text-zinc-500 sm:px-6">No shows or confirmed collections yet.</p>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-950 text-zinc-400 uppercase">
                      <tr>
                        <th className="px-5 py-3">Show</th>
                        <th className="px-5 py-3 text-right">Seats Sold</th>
                        <th className="px-5 py-3 text-right">Online (Razorpay)</th>
                        <th className="px-5 py-3 text-right">Razorpay Fee</th>
                        <th className="px-5 py-3 text-right">Cash</th>
                        <th className="px-5 py-3 text-right">Gross Total</th>
                        <th className="px-5 py-3 text-right">Net You Get</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800">
                      {revenueSummary.shows.map((show) => (
                        <tr key={show.key} className="hover:bg-zinc-800/30">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-white">{show.movieTitle}</span>
                              {!show.isActive && (
                                <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] text-zinc-400">
                                  Inactive
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-zinc-400">
                              {show.theaterName} · {formatShowDateLong(show.showDate)} · {formatShowTime(show.showTime)}
                            </p>
                          </td>
                          <td className="px-5 py-3.5 text-right tabular-nums">
                            <span className="font-semibold text-white">{show.soldCount}</span>
                            <span className="block text-[10px] text-zinc-500">{show.ordersCount} {show.ordersCount === 1 ? "order" : "orders"}</span>
                          </td>
                          <td className="px-5 py-3.5 text-right tabular-nums">
                            <span className="font-semibold text-zinc-200">{formatInrFromPaise(show.onlinePaise)}</span>
                            <span className="block text-[10px] text-zinc-500">{show.onlineSeats} {show.onlineSeats === 1 ? "seat" : "seats"}</span>
                          </td>
                          <td className="px-5 py-3.5 text-right tabular-nums">
                            {show.razorpayFeePaise > 0 ? (
                              <>
                                <span className="font-semibold text-amber-300">
                                  -{formatInrFromPaise(show.razorpayFeePaise, { forceDecimals: true })}
                                </span>
                                <span className="block text-[10px] text-zinc-500">
                                  {show.hasEstimatedFees ? "Est." : "Exact"}
                                </span>
                              </>
                            ) : (
                              <span className="text-zinc-500">₹0</span>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right tabular-nums">
                            <span className="font-semibold text-emerald-400">{formatInrFromPaise(show.cashPaise)}</span>
                            <span className="block text-[10px] text-zinc-500">{show.cashSeats} {show.cashSeats === 1 ? "seat" : "seats"}</span>
                          </td>
                          <td className="px-5 py-3.5 text-right tabular-nums">
                            <strong className="text-sm font-bold text-[#ff5368]">{formatInrFromPaise(show.totalPaise)}</strong>
                          </td>
                          <td className="px-5 py-3.5 text-right tabular-nums">
                            <strong className="text-sm font-extrabold text-emerald-300">
                              {formatInrFromPaise(show.netTotalPaise, { forceDecimals: true })}
                            </strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t border-zinc-700 bg-zinc-950">
                      <tr>
                        <td className="px-5 py-3.5 font-extrabold text-white">Total across all shows</td>
                        <td className="px-5 py-3.5 text-right font-bold tabular-nums text-white">
                          {revenueSummary.totals.soldCount}
                          <span className="block text-[10px] font-normal text-zinc-500">{uniqueOrders} {uniqueOrders === 1 ? "order" : "orders"}</span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold tabular-nums text-zinc-200">
                          {formatInrFromPaise(revenueSummary.totals.onlinePaise)}
                          <span className="block text-[10px] font-normal text-zinc-500">{revenueSummary.totals.onlineSeats} seats</span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold tabular-nums text-amber-300">
                          -{formatInrFromPaise(revenueSummary.totals.razorpayFeePaise, { forceDecimals: true })}
                          <span className="block text-[10px] font-normal text-zinc-500">
                            {revenueSummary.totals.hasEstimatedFees ? "Incl. est." : "Exact"}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold tabular-nums text-emerald-400">
                          {formatInrFromPaise(revenueSummary.totals.cashPaise)}
                          <span className="block text-[10px] font-normal text-zinc-500">{revenueSummary.totals.cashSeats} seats</span>
                        </td>
                        <td className="px-5 py-3.5 text-right tabular-nums">
                          <strong className="text-sm font-bold text-[#ff5368]">{formatInrFromPaise(totalRevenuePaise)}</strong>
                        </td>
                        <td className="px-5 py-3.5 text-right tabular-nums">
                          <strong className="text-base font-black text-emerald-300">
                            {formatInrFromPaise(revenueSummary.totals.netTotalPaise, { forceDecimals: true })}
                          </strong>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <div className="divide-y divide-zinc-800 md:hidden">
                  {revenueSummary.shows.map((show) => (
                    <article key={`rev-mobile-${show.key}`} className="space-y-2.5 p-4 text-xs">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-bold text-white">
                            {show.movieTitle}
                            {!show.isActive && <span className="ml-2 text-[10px] font-normal text-zinc-400">(Inactive)</span>}
                          </p>
                          <p className="mt-0.5 text-zinc-400">
                            {formatShowDateLong(show.showDate)} · {formatShowTime(show.showTime)}
                          </p>
                          <p className="text-[11px] text-zinc-500">{show.theaterName}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <strong className="block text-base font-black text-emerald-300">
                            {formatInrFromPaise(show.netTotalPaise, { forceDecimals: true })}
                          </strong>
                          <span className="text-[10px] text-zinc-400">
                            Net (gross {formatInrFromPaise(show.totalPaise)})
                          </span>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 rounded-xl bg-black/50 p-2.5">
                        <div>
                          <span className="block text-[10px] text-zinc-500">Online</span>
                          <strong className="text-zinc-200">{formatInrFromPaise(show.onlinePaise)}</strong>
                        </div>
                        <div>
                          <span className="block text-[10px] text-zinc-500">Fee {show.hasEstimatedFees ? "(est.)" : ""}</span>
                          <strong className="text-amber-300">
                            -{formatInrFromPaise(show.razorpayFeePaise, { forceDecimals: true })}
                          </strong>
                        </div>
                        <div>
                          <span className="block text-[10px] text-zinc-500">Cash</span>
                          <strong className="text-emerald-400">{formatInrFromPaise(show.cashPaise)}</strong>
                        </div>
                      </div>
                    </article>
                  ))}
                  <div className="flex items-center justify-between bg-zinc-950 p-4">
                    <div>
                      <p className="text-xs font-extrabold text-white">Total across all shows</p>
                      <p className="text-[11px] text-zinc-400">
                        Gross {formatInrFromPaise(totalRevenuePaise)} · Fee -{formatInrFromPaise(revenueSummary.totals.razorpayFeePaise, { forceDecimals: true })}
                      </p>
                    </div>
                    <strong className="text-lg font-black text-emerald-300">
                      {formatInrFromPaise(revenueSummary.totals.netTotalPaise, { forceDecimals: true })}
                    </strong>
                  </div>
                </div>
              </>
            )}
          </section>
        )}

        {activeSection === "overview" && showCapacityOverview.length > 0 && (
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">Show occupancy &amp; blocked seats</h2>
                <p className="mt-1 text-xs text-zinc-500">Live seat count across sold tickets, VIP blocks and general manual blocks.</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection("vips")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                <Crown className="h-3.5 w-3.5 text-amber-300" />
                Open VIP list
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {showCapacityOverview.map((item) => (
                <div key={item.id} className="rounded-xl border border-zinc-800 bg-black/50 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-white">{item.movieTitle}</p>
                      <p className="text-xs text-zinc-400">
                        {item.theaterName} · {formatShowDateLong(item.showDate)} · {formatShowTime(item.showTime)}
                      </p>
                    </div>
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      {item.leftCount} / 86 left
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5">
                      <span className="block text-[10px] uppercase text-zinc-500">Received</span>
                      <strong className="mt-0.5 block text-sm text-[#ff5368]">{formatInrFromPaise(item.totalPaise)}</strong>
                      <span className="block text-[10px] text-zinc-400">
                        {formatInrFromPaise(item.onlinePaise)} online · {formatInrFromPaise(item.cashPaise)} cash
                      </span>
                    </div>
                    <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5">
                      <span className="block text-[10px] uppercase text-zinc-500">Sold</span>
                      <strong className="mt-0.5 block text-sm text-white">{item.soldCount}</strong>
                    </div>
                    <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5">
                      <span className="block text-[10px] uppercase text-zinc-500">Manual blocks</span>
                      <strong className="mt-0.5 block text-sm text-white">{item.totalBlocked}</strong>
                      <span className="block text-[10px] text-zinc-400">
                        {item.vipCount} VIP · {item.generalCount} other
                      </span>
                    </div>
                    <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5">
                      <span className="block text-[10px] uppercase text-zinc-500">VIP seats</span>
                      <strong className="mt-0.5 block text-sm text-amber-300">{item.vipCount}</strong>
                      <span className="block text-[10px] text-zinc-400">Complimentary</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeSection === "overview" && <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-6">
          <div className="mb-4"><h2 className="text-base font-bold">Quick access</h2><p className="mt-1 text-xs text-zinc-500">Jump to the task you need.</p></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["bookings", "Manage bookings", "Search, review, resend or cancel tickets.", Ticket],
              ["vips", "VIP guest list", "Block free VIP seats, check in guests & print list.", Crown],
              ["operations", "Seat & payments", "Set ticket price, block seats or record cash.", Lock],
              ["shows", "Manage shows", "Add showtimes and booking windows.", CalendarDays],
              ["scanner", "Check in tickets", "Open the scanner when guests arrive.", QrCode],
              ["scanners", "Temporary scanners", "Give time-limited scan-only access to volunteers.", UserCheck],
              ["feedback", "Audience feedback", "Read reviews & share the standalone feedback page.", MessageSquare],
            ].map(([key, title, description, Icon]) => <button key={key} type="button" onClick={() => setActiveSection(key)} className="flex min-h-28 items-start gap-3 rounded-xl border border-zinc-800 bg-black/40 p-4 text-left transition hover:border-zinc-600 hover:bg-black/70">
              <span className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-2 text-[#ff5368]"><Icon className="h-4 w-4" /></span><span><strong className="block text-sm text-white">{title}</strong><span className="mt-1 block text-xs leading-5 text-zinc-500">{description}</span></span>
            </button>)}
          </div>
        </section>}

        {activeSection === "feedback" && (
          <Suspense fallback={<SkeletonBlock className="h-64 w-full rounded-2xl" />}>
            <AdminFeedbackSection
              feedbacks={feedbacks}
              onFeedbacksChange={setFeedbacks}
            />
          </Suspense>
        )}

        {activeSection === "scanners" && (
          <Suspense fallback={<SkeletonBlock className="h-64 w-full rounded-2xl" />}>
            <AdminScannersSection
              user={user}
              scanners={temporaryScanners}
              onScannersChange={setTemporaryScanners}
            />
          </Suspense>
        )}

        {activeSection === "vips" && (
          <Suspense fallback={<SkeletonBlock className="h-64 w-full rounded-2xl" />}>
            <AdminVipSection
              userId={user.id}
              showSchedules={showSchedules}
              showOptions={seatMapShowOptions}
              seatBlocks={seatBlocks}
              allBookings={allBookings}
              onBlockSeats={blockSeatsForShow}
              onRefreshSeatBlocks={refreshSeatBlocks}
            />
          </Suspense>
        )}

        {activeSection === "operations" && <>
        <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-4 w-4 text-[#ff233d]" />
              <div>
                <h2 className="text-sm font-bold">Auditorium seat console — block, VIP &amp; cash booking</h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Pick a show once, select seats on the map (or type ranges), then choose General Block / Unblock, VIP Reserve, or Cash Booking below.
                </p>
              </div>
            </div>
          </div>

          <AdminSeatMapPicker
            showOptions={seatMapShowOptions}
            selectedShowKey={effectiveMapShowKey}
            onSelectShowKey={setSelectedMapShowKey}
            allBookings={allBookings}
            pendingHolds={pendingHolds}
            seatBlocks={seatBlocks}
            selectedSeats={mapSelectedSeats}
            onChangeSelectedSeats={setMapSelectedSeats}
            allowBlockedSelection={mapActionMode !== "cash"}
            maxSeats={mapActionMode === "cash" ? 10 : null}
          />

          <div className="space-y-4 border-t border-zinc-800 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={mapQuickInput}
                onChange={(e) => setMapQuickInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleApplyMapQuickSeats();
                  }
                }}
                placeholder="Or type seats / range (e.g. B1-B12, D4)"
                aria-label="Quick select seats or range"
                className="min-w-[210px] flex-1 border border-zinc-700 bg-black px-3 py-2 text-xs uppercase text-white placeholder:normal-case placeholder:text-zinc-500 outline-none focus:border-[#ff1736]"
              />
              <button
                type="button"
                disabled={!mapQuickInput.trim()}
                onClick={handleApplyMapQuickSeats}
                className="border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
              >
                Select on map
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 pt-3">
              <div role="tablist" aria-label="Seat console actions" className="flex flex-wrap gap-2">
                {[
                  ["block", "Block / Unblock", Lock],
                  ["vip", "VIP Block", Crown],
                  ["cash", "Cash Booking", Ticket],
                ].map(([modeKey, label, Icon]) => (
                  <button
                    key={modeKey}
                    type="button"
                    role="tab"
                    aria-selected={mapActionMode === modeKey}
                    onClick={() => switchMapActionMode(modeKey)}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      mapActionMode === modeKey
                        ? "border-[#ff1736] bg-[#ff1736] text-white"
                        : "border-zinc-700 bg-black text-zinc-300 hover:border-zinc-500 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>

              {mapActionMode === "cash" && Number(ticketPrice) > 0 && mapAvailableSelectedSeats.length > 0 && (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300">
                  Collect ₹{(mapAvailableSelectedSeats.length * Number(ticketPrice)).toFixed(2)} ({mapAvailableSelectedSeats.length} × ₹{Number(ticketPrice).toFixed(2)})
                </span>
              )}
            </div>

            {mapActionMode === "block" && (
              <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_auto]">
                <input
                  maxLength={160}
                  value={mapBlockReference}
                  onChange={(e) => setMapBlockReference(e.target.value)}
                  placeholder="Blocked for whom? Reference (optional, e.g. Sponsor, Crew, Ramesh)"
                  aria-label="Reference for whom seats are blocked"
                  className="min-w-[220px] border border-zinc-700 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#ff1736]"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={savingBlock || mapAvailableSelectedSeats.length === 0}
                    onClick={() => handleMapBlockAction("manual")}
                    className="inline-flex min-h-9 items-center gap-1.5 bg-[#ff1736] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#d90024] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    {savingBlock ? "Blocking…" : `Block ${mapAvailableSelectedSeats.length || ""} seat${mapAvailableSelectedSeats.length === 1 ? "" : "s"}`}
                  </button>

                  {mapBlockedSelectedRows.length > 0 && (
                    <>
                      <button
                        type="button"
                        disabled={savingRef || bulkUnblocking}
                        onClick={handleMapSaveReferenceForBlocked}
                        className="inline-flex min-h-9 items-center gap-1.5 border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-100 transition hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {savingRef ? "Saving…" : `Save ref (${mapBlockedSelectedRows.length})`}
                      </button>

                      <button
                        type="button"
                        disabled={bulkUnblocking || savingRef}
                        onClick={handleMapUnblockSelected}
                        className="inline-flex min-h-9 items-center gap-1.5 border border-rose-500/50 bg-rose-950/30 px-4 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-950/60 disabled:opacity-50 cursor-pointer"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        {bulkUnblocking ? "Unblocking…" : `Unblock ${mapBlockedSelectedRows.length} seat${mapBlockedSelectedRows.length === 1 ? "" : "s"}`}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {mapActionMode === "vip" && (
              <div className="space-y-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5">
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <input
                    maxLength={120}
                    value={mapVipName}
                    onChange={(e) => setMapVipName(e.target.value)}
                    placeholder="VIP guest name *"
                    aria-label="VIP guest name for selected seats"
                    className="min-w-0 border border-zinc-700 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#ff1736]"
                  />
                  <input
                    maxLength={200}
                    value={mapVipNotes}
                    onChange={(e) => setMapVipNotes(e.target.value)}
                    placeholder="Notes (role, phone — optional)"
                    aria-label="VIP notes for selected seats"
                    className="min-w-0 border border-zinc-700 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#ff1736]"
                  />
                  <input
                    maxLength={160}
                    value={mapBlockReference}
                    onChange={(e) => setMapBlockReference(e.target.value)}
                    placeholder="Reference (optional)"
                    aria-label="VIP block reference"
                    className="min-w-0 border border-zinc-700 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#ff1736]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-zinc-400">
                    {mapVipAssignableSeats.length > 0
                      ? `${mapVipAssignableSeats.length} seat${mapVipAssignableSeats.length === 1 ? "" : "s"} ready for complimentary VIP assignment (manual blocks selected will also promote to VIP).`
                      : "Click available or general-blocked seats on the map above to assign them to a VIP."}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingBlock || !mapVipName.trim() || mapVipAssignableSeats.length === 0}
                      onClick={() => handleMapBlockAction("vip")}
                      className="inline-flex min-h-9 items-center gap-1.5 bg-amber-500 px-4 py-2 text-xs font-bold text-black transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                    >
                      <Crown className="h-3.5 w-3.5" />
                      {savingBlock ? "Saving…" : `Reserve ${mapVipAssignableSeats.length || ""} for VIP`}
                    </button>
                    {mapBlockedSelectedRows.length > 0 && (
                      <button
                        type="button"
                        disabled={bulkUnblocking}
                        onClick={handleMapUnblockSelected}
                        className="inline-flex min-h-9 items-center gap-1.5 border border-rose-500/50 bg-rose-950/30 px-3.5 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-950/60 disabled:opacity-50 cursor-pointer"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        {bulkUnblocking ? "Unblocking…" : `Unblock (${mapBlockedSelectedRows.length})`}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {mapActionMode === "cash" && (
              <form onSubmit={createCashBooking} className="space-y-3 rounded-xl border border-zinc-800 bg-black/50 p-3.5">
                {!activeCashShow ? (
                  <p className="text-xs text-amber-300">
                    The selected show is inactive. Choose an active show in the dropdown above (or activate it in Shows) to record a cash booking.
                  </p>
                ) : (
                  <>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <input
                        required
                        maxLength={120}
                        value={cashCustomerName}
                        onChange={(event) => setCashCustomerName(event.target.value)}
                        placeholder="Customer name *"
                        className="min-w-0 border border-zinc-700 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#ff1736]"
                      />
                      <input
                        required
                        type="email"
                        maxLength={254}
                        value={cashCustomerEmail}
                        onChange={(event) => setCashCustomerEmail(event.target.value)}
                        placeholder="Customer email *"
                        className="min-w-0 border border-zinc-700 bg-black px-3 py-2 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-[#ff1736]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cashCollected}
                          onChange={(event) => setCashCollected(event.target.checked)}
                          className="accent-[#ff1736]"
                        />
                        I confirm the cash has been collected ({mapAvailableSelectedSeats.length}/10 seats selected).
                      </label>
                      <button
                        type="submit"
                        disabled={creatingCashBooking || !cashCollected || mapAvailableSelectedSeats.length === 0}
                        className="inline-flex min-h-9 items-center gap-1.5 bg-[#ff1736] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#d90024] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                      >
                        <Ticket className="h-3.5 w-3.5" />
                        {creatingCashBooking
                          ? "Creating ticket…"
                          : `Create cash M‑Ticket${mapAvailableSelectedSeats.length ? ` (${mapAvailableSelectedSeats.length})` : ""}`}
                      </button>
                    </div>
                    <p className="text-[11px] text-zinc-500">
                      Ticket appears for a signed-in Google account with the same email and generates one shared QR for all {mapAvailableSelectedSeats.length || "selected"} seats.
                    </p>
                  </>
                )}
              </form>
            )}
          </div>
        </section>

        <form onSubmit={saveTicketPrice} className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex items-start gap-2.5">
            <IndianRupee className="mt-0.5 h-4 w-4 text-[#ff233d]" />
            <div>
              <h2 className="text-sm font-bold">Ticket price</h2>
              <p className="mt-1 text-xs text-zinc-500">Applied to new bookings. Existing reservations keep their original price.</p>
            </div>
          </div>
          <div className="flex gap-2 sm:w-80">
            <label className="flex flex-1 items-center border border-zinc-700 bg-black px-3 text-sm text-zinc-400">
              ₹<input type="number" min="1" max="100000" step="0.01" required value={ticketPrice} onChange={(event) => setTicketPrice(event.target.value)} className="w-full bg-transparent px-2 py-2 text-white outline-none" aria-label="Ticket price in rupees" />
            </label>
            <button type="submit" disabled={savingPrice} className="inline-flex items-center gap-2 bg-[#ff1736] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#d90024] disabled:opacity-60 cursor-pointer"><Save className="h-4 w-4" />{savingPrice ? "Saving…" : "Save price"}</button>
          </div>
        </form>
        </>}

        {activeSection === "shows" && <>
        <section id="show-schedule-manager" className="border border-zinc-800 bg-zinc-950 p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">Show schedule &amp; booking window</h2>
              <p className="mt-1 text-xs text-zinc-500">Add dates and showtimes, or set when bookings open and close. Booking window uses your device timezone.</p>
            </div>
            {editingShowId && <button type="button" onClick={resetShowForm} className="text-xs text-zinc-400 hover:text-white">Cancel edit</button>}
          </div>
          <form onSubmit={saveShow} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <input required maxLength={160} value={showForm.movie_title} onChange={(event) => setShowForm((form) => ({ ...form, movie_title: event.target.value }))} placeholder="Movie title" className="min-w-0 border border-zinc-700 bg-black px-3 py-2 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-[#ff1736]" aria-label="Movie title" />
            <input required maxLength={160} value={showForm.theater_name} onChange={(event) => setShowForm((form) => ({ ...form, theater_name: event.target.value }))} placeholder="Theatre name" className="min-w-0 border border-zinc-700 bg-black px-3 py-2 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-[#ff1736]" aria-label="Theatre name" />
            <label className="text-[10px] text-zinc-500">Show date<input required type="date" value={showForm.show_date} onChange={(event) => setShowForm((form) => ({ ...form, show_date: event.target.value }))} className="mt-1 block w-full border border-zinc-700 bg-black px-3 py-2 text-sm text-white" /></label>
            <label className="text-[10px] text-zinc-500">Show time<input required type="time" value={showForm.show_time} onChange={(event) => setShowForm((form) => ({ ...form, show_time: event.target.value }))} className="mt-1 block w-full border border-zinc-700 bg-black px-3 py-2 text-sm text-white" /></label>
            <input value={showForm.format} onChange={(event) => setShowForm((form) => ({ ...form, format: event.target.value }))} placeholder="Format (e.g. 2D • Digital)" maxLength={80} className="min-w-0 border border-zinc-700 bg-black px-3 py-2 text-sm text-white placeholder:text-zinc-600" aria-label="Show format" />
            <label className="text-[10px] text-zinc-500">Bookings open at (optional)<input type="datetime-local" value={showForm.booking_opens_at} onChange={(event) => setShowForm((form) => ({ ...form, booking_opens_at: event.target.value }))} className="mt-1 block w-full border border-zinc-700 bg-black px-3 py-2 text-sm text-white" /></label>
            <label className="text-[10px] text-zinc-500">Bookings stop at (optional)<input type="datetime-local" value={showForm.booking_closes_at} onChange={(event) => setShowForm((form) => ({ ...form, booking_closes_at: event.target.value }))} className="mt-1 block w-full border border-zinc-700 bg-black px-3 py-2 text-sm text-white" /></label>
            <button type="submit" disabled={savingShow} className="inline-flex items-center justify-center gap-2 bg-[#ff1736] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#d90024] disabled:opacity-60"><Save className="h-4 w-4" />{savingShow ? "Saving…" : editingShowId ? "Save show" : "Add show"}</button>
          </form>
          <p className="mt-2 text-[11px] text-zinc-600">Leave either booking time blank for no limit on that side. The booking window is enforced by the payment service.</p>
          <div className="mt-5 divide-y divide-zinc-800 border-t border-zinc-800">
            {showSchedules.length ? showSchedules.map((show) => (
              <div key={show.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-white">{show.movie_title} <span className="text-zinc-500">· {show.theater_name}</span></p>
                  <p className="mt-1 text-zinc-400">{formatShowDateLong(show.show_date)} · {formatShowTime(show.show_time)} · {show.format}</p>
                  <p className="mt-1 text-zinc-500">Bookings: {show.booking_opens_at ? formatScheduleTime(show.booking_opens_at, true) : "Open now"} → {show.booking_closes_at ? formatScheduleTime(show.booking_closes_at, true) : "No stop time"} · {show.is_active ? "Active" : "Inactive"}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <button type="button" onClick={() => editShow(show)} className="text-zinc-300 hover:text-white">Edit</button>
                  <button type="button" onClick={() => setShowActive(show, !show.is_active)} className={show.is_active ? "text-rose-400 hover:text-rose-300" : "text-emerald-400 hover:text-emerald-300"}>{show.is_active ? "Deactivate" : "Activate"}</button>
                </div>
              </div>
            )) : <p className="py-4 text-xs text-zinc-500">No shows are configured yet.</p>}
          </div>
        </section>
        </>}

        {activeSection === "scanner" && (
          <TicketScannerPanel
            onValidScan={handleValidTicketScan}
            helperContent={
              <>
                <button
                  type="button"
                  onClick={() => setActiveSection("vips")}
                  className="font-semibold text-amber-300 hover:underline cursor-pointer"
                >
                  Checking in a VIP by name? Open VIP list →
                </button>
                {" · "}
                <button
                  type="button"
                  onClick={() => setActiveSection("scanners")}
                  className="font-semibold text-emerald-300 hover:underline cursor-pointer"
                >
                  Manage temporary scanners →
                </button>
              </>
            }
          />
        )}

        {activeSection === "operations" && <>
        <section className="border border-zinc-800 bg-zinc-950">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold">Manually blocked seats</h2>
              <p className="mt-1 text-xs text-zinc-500">
                Showing {filteredSeatBlocks.length} of {seatBlocks.length} active blocks · {vipBlocks.length} VIP · {generalManualBlocks.length} other manual
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center rounded-lg border border-zinc-800 bg-black px-2.5 py-1">
                <Search className="mr-1.5 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="text"
                  value={blockListSearch}
                  onChange={(event) => {
                    setBlockListSearch(event.target.value);
                    setSelectedListBlockKeys([]);
                  }}
                  placeholder="Search seat or reference…"
                  aria-label="Search blocked seats or reference"
                  className="w-36 bg-transparent text-[11px] text-white placeholder:text-zinc-500 outline-none sm:w-44"
                />
              </div>
              <select
                value={blockListShowFilter}
                onChange={(event) => {
                  setBlockListShowFilter(event.target.value);
                  setSelectedListBlockKeys([]);
                }}
                aria-label="Filter blocked seats by show"
                className="rounded-lg border border-zinc-800 bg-black px-2.5 py-1.5 text-[11px] text-white outline-none focus:border-[#ff1736]"
              >
                <option value="all">All shows ({seatBlocks.length})</option>
                {blockShowFilterOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label} ({opt.count})
                  </option>
                ))}
              </select>
              {[
                ["all", `All (${seatBlocks.length})`],
                ["vip", `VIP (${vipBlocks.length})`],
                ["manual", `General (${generalManualBlocks.length})`],
              ].map(([filterKey, label]) => (
                <button
                  key={filterKey}
                  type="button"
                  onClick={() => {
                    setBlockListFilter(filterKey);
                    setSelectedListBlockKeys([]);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    blockListFilter === filterKey
                      ? "border-[#ff1736] bg-[#ff1736]/20 text-white"
                      : "border-zinc-800 bg-black text-zinc-400 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
              {visibleSelectedBlockRows.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={savingRef || bulkUnblocking}
                    onClick={() => handleBulkSetReference(visibleSelectedBlockRows)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-3 w-3" />
                    {savingRef ? "Saving…" : `Set ref (${visibleSelectedBlockRows.length})`}
                  </button>
                  <button
                    type="button"
                    disabled={bulkUnblocking || savingRef}
                    onClick={async () => {
                      setBulkUnblocking(true);
                      await bulkUnblockBlockRows(visibleSelectedBlockRows);
                      setBulkUnblocking(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/50 bg-rose-950/30 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-950/60 disabled:opacity-50 cursor-pointer"
                  >
                    <Unlock className="h-3 w-3" />
                    {bulkUnblocking ? "Unblocking…" : `Unblock selected (${visibleSelectedBlockRows.length})`}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setActiveSection("vips")}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20 cursor-pointer"
              >
                <Crown className="h-3 w-3" />
                VIP check-in list
              </button>
            </div>
          </div>
          {filteredSeatBlocks.length > 0 && (
            <div className="flex items-center justify-between border-b border-zinc-800/80 bg-black/40 px-4 py-2 text-[11px] text-zinc-400">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allVisibleBlocksSelected}
                  onChange={() => {
                    if (allVisibleBlocksSelected) setSelectedListBlockKeys([]);
                    else setSelectedListBlockKeys(filteredSeatBlocks.map(makeBlockKey));
                  }}
                  className="accent-[#ff1736]"
                />
                <span>Select all shown ({filteredSeatBlocks.length})</span>
              </label>
              {visibleSelectedBlockRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedListBlockKeys([])}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  Clear selection
                </button>
              )}
            </div>
          )}
          {filteredSeatBlocks.length ? <div className="divide-y divide-zinc-800">
            {filteredSeatBlocks.map((block) => {
              const blockKey = makeBlockKey(block);
              const isVip = block.block_type === "vip";
              const isAssigning = assigningBlockKey === blockKey;
              const isEditingRef = editingRefBlockKey === blockKey;
              const isChecked = selectedListKeySet.has(blockKey);
              return <div key={blockKey} className="space-y-2 px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => {
                        setSelectedListBlockKeys((prev) =>
                          prev.includes(blockKey)
                            ? prev.filter((k) => k !== blockKey)
                            : [...prev, blockKey]
                        );
                      }}
                      aria-label={`Select blocked seat ${block.seat}`}
                      className="accent-[#ff1736] cursor-pointer"
                    />
                    <span className="font-bold text-white">{block.seat}</span>
                    {isVip && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        <Crown className="h-3 w-3" />
                        VIP · {block.vip_name}
                      </span>
                    )}
                    {block.block_reference && (
                      <span className="inline-flex items-center rounded-full border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-zinc-200">
                        For: {block.block_reference}
                      </span>
                    )}
                    {isVip && block.vip_notes && (
                      <span className="text-[11px] text-zinc-400">({block.vip_notes})</span>
                    )}
                    <span className="text-zinc-600">·</span>
                    <span className="text-zinc-300">{block.movie_title}</span>
                    <span className="text-zinc-600">·</span>
                    <span className="text-zinc-400">{block.theater_name}, {formatShowDateLong(block.show_date)} · {formatShowTime(block.show_time)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => startEditingReference(block)}
                      className="text-zinc-300 transition hover:text-white cursor-pointer"
                    >
                      {block.block_reference ? "Edit ref" : "Add ref"}
                    </button>
                    {!isVip && (
                      <button
                        type="button"
                        onClick={() => startAssigningVip(block)}
                        className="inline-flex items-center gap-1 text-amber-300 transition hover:text-amber-200 cursor-pointer"
                      >
                        <Crown className="h-3.5 w-3.5" />
                        Assign VIP
                      </button>
                    )}
                    <button type="button" onClick={() => removeSeatBlock(block)} disabled={releasingBlockKey === blockKey} className="inline-flex items-center gap-1.5 text-zinc-400 transition hover:text-[#ff5368] disabled:cursor-wait disabled:opacity-50 cursor-pointer" aria-label={`Unblock seat ${block.seat}`}><Unlock className="h-3.5 w-3.5" />{releasingBlockKey === blockKey ? "Unblocking…" : "Unblock seat"}</button>
                  </div>
                </div>
                {isEditingRef && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-800 bg-black p-2.5">
                    <input
                      value={editBlockReference}
                      maxLength={160}
                      onChange={(e) => setEditBlockReference(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          saveEditReference(block);
                        }
                      }}
                      placeholder="Blocked for whom? (leave blank to clear)"
                      aria-label={`Reference for seat ${block.seat}`}
                      className="min-w-[200px] flex-1 rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#ff1736]"
                    />
                    <button
                      type="button"
                      disabled={savingRef}
                      onClick={() => saveEditReference(block)}
                      className="rounded bg-[#ff1736] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#d90024] disabled:opacity-50 cursor-pointer"
                    >
                      {savingRef ? "Saving…" : "Save ref"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRefBlockKey(null);
                        setEditBlockReference("");
                      }}
                      className="rounded border border-zinc-700 px-3 py-1.5 text-[11px] text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
                {isAssigning && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-800 bg-black p-2.5">
                    <input
                      value={assignVipName}
                      maxLength={120}
                      onChange={(e) => setAssignVipName(e.target.value)}
                      placeholder="VIP guest name *"
                      className="min-w-[180px] flex-1 rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#ff1736]"
                    />
                    <input
                      value={assignVipNotes}
                      maxLength={200}
                      onChange={(e) => setAssignVipNotes(e.target.value)}
                      placeholder="Notes (optional)"
                      className="min-w-[160px] flex-1 rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#ff1736]"
                    />
                    <button
                      type="button"
                      disabled={savingAssignVip}
                      onClick={() => saveAssignVip(block)}
                      className="rounded bg-[#ff1736] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#d90024] disabled:opacity-50 cursor-pointer"
                    >
                      {savingAssignVip ? "Saving…" : "Save VIP"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssigningBlockKey(null)}
                      className="rounded border border-zinc-700 px-3 py-1.5 text-[11px] text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>;
            })}
          </div> : <p className="px-4 py-5 text-xs text-zinc-500">No seats match this filter.</p>}
        </section>
        </>}

        {/* Live Attendee Table */}
        {activeSection === "bookings" && <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
          <div className="p-4 border-b border-zinc-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-sm">All Bookings &amp; Attendees</h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Showing {filteredBookingOrders.length} {filteredBookingOrders.length === 1 ? "booking" : "bookings"} ({filteredSeatCount} {filteredSeatCount === 1 ? "member" : "members"}) ·{" "}
                  <strong className="text-[#ff5368]">{formatInrFromPaise(filteredRevenuePaise)}</strong>
                  {bookingShowFilter !== "all" || searchTerm ? ` (Total all shows: ${formatInrFromPaise(totalRevenuePaise)})` : " total"}
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                <select
                  value={bookingShowFilter}
                  onChange={(e) => { setBookingShowFilter(e.target.value); setBookingPage(1); }}
                  aria-label="Filter bookings by show"
                  className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#ff1736]"
                >
                  <option value="all">All shows ({formatInrFromPaise(totalRevenuePaise)})</option>
                  {revenueSummary.shows.map((show) => (
                    <option key={show.key} value={show.key}>
                      {show.movieTitle} · {formatShowDateLong(show.showDate)} · {formatShowTime(show.showTime)} ({formatInrFromPaise(show.totalPaise)})
                    </option>
                  ))}
                </select>
                <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 w-full sm:w-72">
                  <Search className="w-4 h-4 text-zinc-500 mr-2" />
                  <input
                    type="text"
                    placeholder="Search Booking ID, Name, Phone, Seat..."
                    value={searchTerm}
                    onChange={(e) => { setSearchTerm(e.target.value); setBookingPage(1); }}
                    className="bg-transparent text-xs text-white w-full outline-none"
                  />
                </div>
              </div>
            </div>

            {revenueSummary.shows.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => { setBookingShowFilter("all"); setBookingPage(1); }}
                  className={`rounded-full border px-3 py-1 font-semibold transition cursor-pointer ${
                    bookingShowFilter === "all"
                      ? "border-[#ff1736] bg-[#ff1736]/15 text-white"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white"
                  }`}
                >
                  All shows · {formatInrFromPaise(totalRevenuePaise)}
                </button>
                {revenueSummary.shows.map((show) => (
                  <button
                    key={`pill-${show.key}`}
                    type="button"
                    onClick={() => { setBookingShowFilter(show.key); setBookingPage(1); }}
                    className={`rounded-full border px-3 py-1 transition cursor-pointer ${
                      bookingShowFilter === show.key
                        ? "border-[#ff1736] bg-[#ff1736]/15 font-semibold text-white"
                        : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-600"
                    }`}
                  >
                    {formatShowDateLong(show.showDate)} · {formatShowTime(show.showTime)}:{" "}
                    <strong className="text-[#ff5368]">{formatInrFromPaise(show.totalPaise)}</strong>
                    <span className="ml-1 text-zinc-500">({show.soldCount})</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950 text-zinc-400 uppercase">
                <tr>
                  <th className="px-4 py-3">Booking ID</th>
                  <th className="px-4 py-3">Attendee</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Theater &amp; Show</th>
                  <th className="px-4 py-3">Seats</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {loadingData ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-zinc-400">
                      Loading live bookings...
                    </td>
                  </tr>
                ) : filteredBookingOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-zinc-500">
                      No matching bookings found.
                    </td>
                  </tr>
                ) : (
                  paginatedBookings.map((order) => (
                    <tr key={order.bookingId} className="hover:bg-zinc-800/40">
                      <td className="px-4 py-3 font-mono font-bold text-rose-400">
                        <div>{order.bookingId}</div>
                        {order.allScanned && (
                          <span className="mt-1 inline-block rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-sans text-[10px] font-semibold text-emerald-300">
                            Checked in
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-white">{order.customerName}</p>
                        <span className="mt-1 inline-block rounded-full border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                          {order.memberCount} {order.memberCount === 1 ? "member" : "members"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-zinc-300">{order.customerEmail || "—"}</td>
                      <td className="px-4 py-3 text-zinc-400">
                        {order.theaterName} • {order.showDate} ({order.showTime})
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {order.seats.map((seatItem) => (
                            <span
                              key={seatItem.id}
                              className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-950 px-1.5 py-0.5 text-[11px] font-bold text-white"
                            >
                              {seatItem.seat}
                              {order.memberCount > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSingleSeat(seatItem.id, seatItem.seat)}
                                  title={`Cancel seat ${seatItem.seat}`}
                                  aria-label={`Cancel seat ${seatItem.seat}`}
                                  className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-zinc-400">
                        {order.paymentMethod === "cash" ? (
                          <span className="font-sans font-semibold text-emerald-400">Paid by cash</span>
                        ) : (
                          (() => {
                            const feeRow = order.paymentId ? paymentFeeById.get(order.paymentId) : null;
                            const feePaise = feeRow
                              ? Math.round(Number(feeRow.fee_paise || 0))
                              : order.memberCount * DEFAULT_ESTIMATED_FEE_PER_SEAT_PAISE;
                            const netPaise = Math.max(0, order.totalPaise - feePaise);
                            return (
                              <div className="space-y-0.5">
                                <div>{order.paymentId || "Razorpay"}</div>
                                <div className="font-sans text-[10px] text-amber-300/90">
                                  Fee -{formatInrFromPaise(feePaise, { forceDecimals: true })}
                                  {feeRow ? "" : " (est.)"} ·{" "}
                                  <span className="text-emerald-300">
                                    Net {formatInrFromPaise(netPaise, { forceDecimals: true })}
                                  </span>
                                </div>
                              </div>
                            );
                          })()
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-[#ff5368]">
                        {formatInrFromPaise(order.totalPaise)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {order.paymentMethod === "cash" && <button type="button" onClick={() => resendCashTicket(order.bookingId)} disabled={resendingCashBooking === order.bookingId} title="Resend ticket email" className="mr-2 text-zinc-500 hover:text-emerald-400 p-1 rounded transition disabled:opacity-50"><Mail className="w-4 h-4 inline" /></button>}
                        <button
                          type="button"
                          onClick={() => handleDeleteBooking(order.bookingId, order.seatLabels, order.customerName)}
                          title="Cancel & Release Booking"
                          className="text-zinc-500 hover:text-rose-500 p-1 rounded transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="divide-y divide-zinc-800 md:hidden">
            {loadingData ? <p className="px-4 py-8 text-center text-sm text-zinc-400">Loading live bookings…</p> : paginatedBookings.length === 0 ? <p className="px-4 py-8 text-center text-sm text-zinc-500">No matching bookings found.</p> : paginatedBookings.map((order) => (
              <article key={`mobile-${order.bookingId}`} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-bold text-rose-400 break-all">{order.bookingId}</p>
                    <p className="mt-1 truncate text-sm font-semibold text-white">
                      {order.customerName}{" "}
                      <span className="ml-1 inline-block rounded-full border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] font-semibold text-zinc-300">
                        {order.memberCount} {order.memberCount === 1 ? "member" : "members"}
                      </span>
                    </p>
                    <p className="truncate text-xs text-zinc-400">{order.customerEmail || "No email"}</p>
                  </div>
                  <strong className="shrink-0 text-sm text-[#ff5368]">{formatInrFromPaise(order.totalPaise)}</strong>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-black/50 p-3 text-xs">
                  <span className="text-zinc-500">Seats ({order.memberCount})</span><span className="text-right font-bold">{order.seatLabels.join(", ")}</span>
                  <span className="text-zinc-500">Show</span><span className="text-right text-zinc-300">{order.showDate} · {order.showTime}</span>
                  <span className="text-zinc-500">Theatre</span><span className="truncate text-right text-zinc-300">{order.theaterName}</span>
                  <span className="text-zinc-500">Payment</span><span className="text-right">{order.paymentMethod === "cash" ? <span className="font-semibold text-emerald-400">Paid by cash</span> : <span className="text-zinc-300">Razorpay</span>}</span>
                </div>
                <div className="flex justify-end gap-2">
                  {order.paymentMethod === "cash" && <button type="button" onClick={() => resendCashTicket(order.bookingId)} disabled={resendingCashBooking === order.bookingId} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-700 px-3 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"><Mail className="h-4 w-4" />Resend ticket</button>}
                  <button type="button" onClick={() => handleDeleteBooking(order.bookingId, order.seatLabels, order.customerName)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-rose-900/70 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-950/40"><Trash2 className="h-4 w-4" />Cancel</button>
                </div>
              </article>
            ))}
          </div>
          <div className="flex flex-col gap-3 border-t border-zinc-800 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-zinc-500">{filteredBookingOrders.length ? `Showing ${(visibleBookingPage - 1) * bookingsPerPage + 1}–${Math.min(visibleBookingPage * bookingsPerPage, filteredBookingOrders.length)} of ${filteredBookingOrders.length} bookings` : "No bookings to display"}</p>
            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <button type="button" onClick={() => setBookingPage((page) => Math.max(1, page - 1))} disabled={visibleBookingPage <= 1} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-zinc-700 px-3 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft className="h-4 w-4" />Previous</button>
              <span className="px-2 text-xs tabular-nums text-zinc-400">Page {visibleBookingPage} of {bookingPageCount}</span>
              <button type="button" onClick={() => setBookingPage((page) => Math.min(bookingPageCount, page + 1))} disabled={visibleBookingPage >= bookingPageCount} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-zinc-700 px-3 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40">Next<ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        </div>}
      </div>
    </div>
  );
}
