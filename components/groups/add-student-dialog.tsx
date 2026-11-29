"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import {
  Search,
  QrCode,
  UserPlus,
  Check,
  AlertCircle,
  Link as LinkIcon,
  Copy,
  Share2,
  Send,
  Clock,
  Loader2
} from "lucide-react";
import { StudentProfile } from "@/data/students-data";
import { QrProfileScanner, stopAllVideoStreams } from "./qr-profile-scanner";
import { toast } from "sonner";

function formatGradeLabel(grade?: string | null): string {
  if (!grade) return "-";
  return grade
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

interface AddStudentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupName: string;
  groupId: string;
  existingStudentIds: string[];
  onStudentAdded: (student: StudentProfile) => void;
  onStudentInvited?: (student: StudentProfile) => Promise<boolean | void> | boolean | void;
  pendingInvitedIds?: string[];
  initialTab?: "search" | "qr" | "invite";
}

export function AddStudentDialog({
  open,
  onOpenChange,
  groupName,
  groupId,
  existingStudentIds,
  onStudentAdded,
  onStudentInvited,
  pendingInvitedIds = [],
  initialTab = "search"
}: AddStudentDialogProps) {
  const [activeTab, setActiveTab] = useState<"search" | "qr" | "invite">(initialTab);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<StudentProfile[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasCopied, setHasCopied] = useState(false);
  const [localInvitedIds, setLocalInvitedIds] = useState<string[]>([]);
  const [invitingStudentId, setInvitingStudentId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !groupId) return;
    let cancelled = false;
    fetch(`/api/groups/${encodeURIComponent(groupId)}/invite`)
      .then((r) => r.json())
      .then((res) => {
        if (!cancelled && res?.success && Array.isArray(res.pendingUserIds)) {
          setLocalInvitedIds(res.pendingUserIds);
        }
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [open, groupId]);

  // State pop up sukses QR scan (1 detik & bisa ditutup langsung)
  const [qrSuccessMessage, setQrSuccessMessage] = useState<string | null>(null);
  const qrTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Link undangan grup kelas (mengarah langsung ke halaman grup di App GameForSmart)
  const appBaseUrl = (
    process.env.NEXT_PUBLIC_AUTH_BASE_URL || "https://app.gameforsmart.my.id"
  ).replace(/\/+$/, "");
  const inviteLink = `${appBaseUrl}/groups/${groupId}`;

  // Search API saat searchQuery berubah
  useEffect(() => {
    let cancelled = false;
    const q = searchQuery.trim();

    setIsLoading(true);
    fetch(`/api/students/search?q=${encodeURIComponent(q)}`)
      .then((r) => r.json())
      .then((res) => {
        if (!cancelled && res.success) {
          setSearchResults(res.students || []);
        }
      })
      .catch(() => {
        if (!cancelled) setSearchResults([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [searchQuery]);

  // Efek ganti tab: Jika bukan "qr", matikan kamera seketika
  const handleTabChange = (tab: "search" | "qr" | "invite") => {
    if (tab !== "qr") {
      stopAllVideoStreams();
    }
    setActiveTab(tab);
  };

  // Efek buka/tutup dialog
  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      stopAllVideoStreams();
      setActiveTab("search");
      setQrSuccessMessage(null);
    }
    onOpenChange(isOpen);
  };

  // Pastikan saat komponen dialog unmount atau open berubah jadi false, stream mati
  useEffect(() => {
    if (!open) {
      stopAllVideoStreams();
    }
    return () => {
      stopAllVideoStreams();
    };
  }, [open]);

  const handleInvite = async (student: StudentProfile) => {
    if (existingStudentIds.includes(student.id)) {
      toast.warning(`${student.fullname} sudah berada di grup ${groupName}`);
      return;
    }

    if (localInvitedIds.includes(student.id) || pendingInvitedIds.includes(student.id)) {
      toast.info(`Undangan untuk @${student.username} sudah dikirim dan menunggu konfirmasi.`);
      return;
    }

    setInvitingStudentId(student.id);
    try {
      if (onStudentInvited) {
        const ok = await onStudentInvited(student);
        if (ok !== false) {
          setLocalInvitedIds((prev) =>
            prev.includes(student.id) ? prev : [...prev, student.id]
          );
        }
      } else {
        const res = await fetch(`/api/groups/${encodeURIComponent(groupId)}/invite`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ studentId: student.id })
        });
        const data = await res.json();
        if (!res.ok || !data?.success) {
          toast.error(data?.error || `Gagal mengirim undangan ke @${student.username}`);
          return;
        }
        setLocalInvitedIds((prev) =>
          prev.includes(student.id) ? prev : [...prev, student.id]
        );
        toast.success(`Undangan bergabung ke ${groupName} dikirim ke @${student.username}!`);
      }
    } catch {
      toast.error(`Gagal mengirim undangan ke @${student.username}`);
    } finally {
      setInvitingStudentId(null);
    }
  };

  // Handler: Scan QR otomatis memasukkan siswa ke grup, pop up 1 detik, lalu bisa lanjut scan
  const handleQrDetected = async (username: string) => {
    try {
      const res = await fetch(`/api/students/search?q=${encodeURIComponent(username)}`);
      const data = await res.json();

      if (data.success && data.students && data.students.length > 0) {
        const found: StudentProfile =
          data.students.find(
            (s: StudentProfile) => s.username.toLowerCase() === username.toLowerCase()
          ) || data.students[0];

        // Jika sudah ada di grup
        if (existingStudentIds.includes(found.id)) {
          setQrSuccessMessage(`@${found.username} sudah terdaftar di grup ini`);
        } else {
          // Otomatis tambahkan ke grup
          onStudentAdded(found);
          setQrSuccessMessage(`@${found.username} telah masuk ke grup`);
          toast.success(`@${found.username} berhasil ditambahkan ke ${groupName}`);
        }

        // Timer pop up selama 1 detik (1000ms), lalu otomatis hilang dan bisa lanjut scan
        if (qrTimerRef.current) {
          clearTimeout(qrTimerRef.current);
        }
        qrTimerRef.current = setTimeout(() => {
          setQrSuccessMessage(null);
        }, 1000);
      } else {
        toast.error(`Siswa @${username} tidak ditemukan.`);
      }
    } catch {
      toast.error("Gagal memuat profil dari QR Code.");
    }
  };

  const handleCopyLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(inviteLink);
      setHasCopied(true);
      toast.success("Tautan undangan kelas disalin ke clipboard!");
      setTimeout(() => setHasCopied(false), 2000);
    }
  };

  const handleShareWhatsApp = () => {
    const text = `Yuk gabung ke kelas ${groupName} di GameForSmart: ${inviteLink}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const handleShareNative = async () => {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Undangan Kelas ${groupName}`,
          text: `Gabung ke kelas ${groupName} di GameForSmart`,
          url: inviteLink
        });
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") return;
      }
    }
    handleCopyLink();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[540px] p-6 rounded-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-xl font-bold flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-orange-600" />
            Tambah Siswa ke Grup
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Grup Target: <span className="font-semibold text-foreground">{groupName}</span>
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={activeTab}
          onValueChange={(v: any) => handleTabChange(v)}
          className="w-full mt-2"
        >
          <TabsList className="grid w-full grid-cols-3 rounded-xl mb-4">
            <TabsTrigger value="search" className="flex items-center gap-1.5 text-xs py-2">
              <Search className="w-3.5 h-3.5" /> Invite
            </TabsTrigger>
            <TabsTrigger value="qr" className="flex items-center gap-1.5 text-xs py-2">
              <QrCode className="w-3.5 h-3.5" /> Scan QR
            </TabsTrigger>
            <TabsTrigger value="invite" className="flex items-center gap-1.5 text-xs py-2">
              <LinkIcon className="w-3.5 h-3.5" /> Invited Links
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: KETIK USERNAME SISWA */}
          <TabsContent value="search" className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Ketik username (contoh: budi_santoso) atau nama..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 rounded-xl"
              />
            </div>

            {/* List Hasil Pencarian */}
            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {isLoading ? (
                <div className="text-center py-8 text-xs text-muted-foreground">
                  Memuat profil siswa...
                </div>
              ) : searchResults.length === 0 ? (
                <div className="text-center py-8 text-xs text-muted-foreground flex flex-col items-center gap-2">
                  <AlertCircle className="w-6 h-6 text-muted-foreground" />
                  <span>Tidak ada siswa dengan kata kunci "{searchQuery}"</span>
                </div>
              ) : (
                searchResults.map((student) => {
                  const isAlreadyInGroup = existingStudentIds.includes(student.id);
                  const isPendingInvite =
                    localInvitedIds.includes(student.id) || pendingInvitedIds.includes(student.id);
                  const isInvitingThis = invitingStudentId === student.id;
                  return (
                    <div
                      key={student.id}
                      className="p-3 rounded-2xl border bg-card hover:bg-muted/40 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar className="w-10 h-10 border">
                          <AvatarImage src={student.avatarUrl} alt={student.fullname} />
                          <AvatarFallback>
                            {student.fullname.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-semibold truncate">
                              {student.fullname}
                            </h4>
                          </div>
                          <p className="text-xs text-muted-foreground truncate">
                            @{student.username} • {formatGradeLabel(student.grade)}
                          </p>
                        </div>
                      </div>

                      <Button
                        size="sm"
                        disabled={isAlreadyInGroup || isPendingInvite || isInvitingThis}
                        onClick={() => handleInvite(student)}
                        className={`shrink-0 rounded-xl text-xs font-semibold ${isAlreadyInGroup || isPendingInvite
                          ? "bg-muted text-muted-foreground hover:bg-muted"
                          : "bg-orange-600 hover:bg-orange-700 text-white"
                          }`}
                      >
                        {isInvitingThis ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> Mengirim...
                          </>
                        ) : isAlreadyInGroup ? (
                          <>
                            <Check className="w-3.5 h-3.5 mr-1" /> Terdaftar
                          </>
                        ) : isPendingInvite ? (
                          <>
                            <Clock className="w-3.5 h-3.5 mr-1" /> Menunggu
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5 mr-1" /> Invite
                          </>
                        )}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </TabsContent>

          {/* TAB 2: SCAN QR CODE DARI PROFIL SISWA */}
          <TabsContent value="qr" className="space-y-4">
            {open && activeTab === "qr" && (
              <QrProfileScanner
                onScanSuccess={handleQrDetected}
                successMessage={qrSuccessMessage}
                onDismissSuccess={() => setQrSuccessMessage(null)}
              />
            )}
          </TabsContent>

          {/* TAB 3: INVITED LINKS */}
          <TabsContent value="invite" className="space-y-3 pt-1">
            <div className="p-4 rounded-2xl bg-orange-50/50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/40 space-y-3">
              <div className="rounded-xl border bg-background px-3 py-2.5 text-xs font-mono leading-relaxed break-all select-all text-foreground">
                {inviteLink}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <Button
                  type="button"
                  onClick={handleCopyLink}
                  className="rounded-xl text-xs gap-1.5 bg-orange-600 hover:bg-orange-700 text-white"
                >
                  {hasCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handleShareWhatsApp}
                  className="rounded-xl text-xs gap-1.5 border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-700 dark:text-emerald-400"
                >
                  <Share2 className="w-3.5 h-3.5" /> WhatsApp
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handleShareNative}
                  className="rounded-xl text-xs gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" /> Lainnya
                </Button>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
