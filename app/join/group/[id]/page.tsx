"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Users, ArrowRight, Loader2, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface PublicGroupInfo {
  id: string;
  name: string;
  grade?: string;
  category?: string;
  memberCount?: number;
}

export default function JoinGroupPage() {
  const params = useParams<{ id: string }>();
  const groupId = params?.id || "";

  const [group, setGroup] = useState<PublicGroupInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const appBaseUrl = (
    process.env.NEXT_PUBLIC_AUTH_BASE_URL || "https://app.gameforsmart.my.id"
  ).replace(/\/+$/, "");

  useEffect(() => {
    if (!groupId) return;
    setIsLoading(true);
    fetch(`/api/groups/${encodeURIComponent(groupId)}/members?page=1&limit=1`)
      .then((r) => r.json())
      .then((res) => {
        if (res?.success) {
          setGroup({
            id: groupId,
            name: res.groupName || "Kelas GameForSmart",
            memberCount: res.pagination?.total ?? 0
          });
        } else {
          setError(res?.error || "Grup tidak ditemukan");
        }
      })
      .catch(() => setError("Gagal memuat informasi grup"))
      .finally(() => setIsLoading(false));
  }, [groupId]);

  const targetGroupUrl = `${appBaseUrl}/groups/${encodeURIComponent(groupId)}`;

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md rounded-3xl border shadow-sm">
        <CardHeader className="text-center space-y-2 pb-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-600">
            <Users className="w-6 h-6" />
          </div>
          <CardTitle className="text-xl font-bold">Undangan Bergabung Kelas</CardTitle>
          <CardDescription className="text-xs">
            Masuk ke kelas melalui aplikasi GameForSmart untuk mulai mengerjakan tugas dan kuis.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex flex-col items-center py-6 gap-2 text-xs text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin text-orange-600" />
              <span>Memuat informasi kelas...</span>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center py-6 gap-2 text-center">
              <AlertCircle className="w-6 h-6 text-rose-500" />
              <p className="text-sm font-semibold text-foreground">{error}</p>
              <Link href="/login">
                <Button variant="outline" size="sm" className="mt-2 rounded-xl text-xs">
                  Kembali ke Login
                </Button>
              </Link>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border bg-muted/40 p-4 text-center space-y-1">
                <p className="text-xs text-muted-foreground">Kelas Tujuan</p>
                <p className="text-base font-bold text-foreground">{group?.name}</p>
                {typeof group?.memberCount === "number" && (
                  <p className="text-xs text-muted-foreground">{group.memberCount} siswa terdaftar</p>
                )}
              </div>

              <a href={targetGroupUrl} className="block">
                <Button className="w-full h-10 rounded-xl text-xs font-semibold gap-2 bg-orange-600 hover:bg-orange-700 text-white">
                  <span>Buka & Gabung Kelas di GameForSmart</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </a>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

