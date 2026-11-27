import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Check, MessageSquare, Send, ShieldCheck, XCircle } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatTransactionLabel } from '../lib/collegeUtils';
import { ExchangeRequest, FIELD_LIMITS, RequestMessage, StudentProfile } from '../types';

interface RequestsViewProps {
  user: User | null;
  profile: StudentProfile | null;
  incomingRequests: ExchangeRequest[];
  outgoingRequests: ExchangeRequest[];
  onSignIn: () => void;
  onOpenVerify: () => void;
}

function RequestChatThread({
  request,
  user,
  profile,
}: {
  request: ExchangeRequest;
  user: User;
  profile: StudentProfile | null;
}) {
  const [messages, setMessages] = useState<RequestMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const messagesRef = collection(db, 'exchangeRequests', request.id, 'messages');
    const q = query(
      messagesRef,
      where(request.ownerId === user.uid ? 'ownerId' : 'requesterId', '==', user.uid)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: RequestMessage[] = snap.docs
          .map((d) => d.data() as RequestMessage)
          .sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
        setMessages(rows);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `exchangeRequests/${request.id}/messages`);
      }
    );
    return () => unsub();
  }, [request.id, request.ownerId, user.uid]);

  const canSend = request.status === 'pending' || request.status === 'accepted';

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || !canSend) return;

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setSending(true);
    try {
      await setDoc(doc(db, 'exchangeRequests', request.id, 'messages', msgId), {
        id: msgId,
        requestId: request.id,
        ownerId: request.ownerId,
        requesterId: request.requesterId,
        senderId: user.uid,
        senderName: (profile?.displayName || user.displayName || 'Student').slice(
          0,
          FIELD_LIMITS.displayNameMax
        ),
        text: clean.slice(0, FIELD_LIMITS.chatTextMax),
        createdAt: serverTimestamp(),
      });
      setText('');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `exchangeRequests/${request.id}/messages/${msgId}`
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mt-4 pt-4 border-t border-zinc-200">
      <div className="text-xs font-medium text-zinc-700 mb-2 flex items-center gap-1.5">
        <MessageSquare className="w-3.5 h-3.5 text-zinc-500" />
        <span>Campus Handoff Messages</span>
      </div>

      <div className="space-y-2 max-h-48 overflow-y-auto mb-3 pr-1">
        {messages.length === 0 ? (
          <p className="text-xs text-zinc-500">
            No messages yet. Coordinate pickup time and campus location here.
          </p>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === user.uid;
            return (
              <div
                key={m.id}
                className={`p-2.5 rounded-lg text-xs ${
                  mine
                    ? 'bg-blue-50 text-zinc-900 ml-8 border border-blue-100'
                    : 'bg-zinc-50 text-zinc-800 mr-8 border border-zinc-200'
                }`}
              >
                <div className="font-semibold text-[11px] text-zinc-600 mb-0.5">
                  {m.senderName}
                </div>
                <div className="leading-relaxed">{m.text}</div>
              </div>
            );
          })
        )}
      </div>

      {canSend && (
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            maxLength={FIELD_LIMITS.chatTextMax}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Write a handoff message..."
            className="flex-1 px-3 py-2 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="px-3 py-2 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-zinc-800 disabled:opacity-50 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      )}
    </div>
  );
}

export function RequestsView({
  user,
  profile,
  incomingRequests,
  outgoingRequests,
  onSignIn,
  onOpenVerify,
}: RequestsViewProps) {
  const [subTab, setSubTab] = useState<'incoming' | 'outgoing'>('incoming');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!user) {
    return (
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-zinc-200 rounded-xl p-8 text-center">
          <h1 className="text-2xl font-semibold text-zinc-900 mb-2">
            Sign in to view exchange requests
          </h1>
          <p className="text-sm text-zinc-600 max-w-md mx-auto mb-6">
            Manage incoming borrow, rent, lend, and buy inquiries from verified students across
            campuses.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 bg-[#1D4ED8] text-white text-sm font-medium rounded-lg hover:bg-[#1E40AF] transition-colors cursor-pointer"
          >
            Sign In with Google
          </button>
        </div>
      </section>
    );
  }

  const handleOwnerDecision = async (
    req: ExchangeRequest,
    decision: 'accepted' | 'declined' | 'returned' | 'completed'
  ) => {
    setBusyId(req.id);
    try {
      const batch = writeBatch(db);
      const reqRef = doc(db, 'exchangeRequests', req.id);
      batch.update(reqRef, {
        status: decision,
        updatedAt: serverTimestamp(),
      });

      const listingRef = doc(db, 'listings', req.listingId);
      if (decision === 'accepted') {
        batch.update(listingRef, { status: 'reserved', updatedAt: serverTimestamp() });
      } else if (decision === 'returned') {
        batch.update(listingRef, { status: 'available', updatedAt: serverTimestamp() });
      } else if (decision === 'completed') {
        batch.update(listingRef, { status: 'completed', updatedAt: serverTimestamp() });
      }

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `exchangeRequests/${req.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelRequest = async (req: ExchangeRequest) => {
    setBusyId(req.id);
    try {
      await updateDoc(doc(db, 'exchangeRequests', req.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `exchangeRequests/${req.id}`);
    } finally {
      setBusyId(null);
    }
  };

  const activeList = subTab === 'incoming' ? incomingRequests : outgoingRequests;

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-semibold text-zinc-900">Exchange Requests</h1>
          <p className="text-sm text-zinc-600 mt-1">
            Coordinate pickups, deposits, and returns with verified college students.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-zinc-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setSubTab('incoming')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'incoming'
                ? 'bg-white text-zinc-900 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Incoming ({incomingRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('outgoing')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'outgoing'
                ? 'bg-white text-zinc-900 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Sent by Me ({outgoingRequests.length})
          </button>
        </div>
      </div>

      {!profile?.collegeVerified && (
        <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-amber-950">
            Verify your college email address to send or respond to student exchange requests.
          </div>
          <button
            type="button"
            onClick={onOpenVerify}
            className="px-3.5 py-2 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Verify College Email
          </button>
        </div>
      )}

      {activeList.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl p-10 text-center">
          <p className="text-base font-medium text-zinc-900">
            {subTab === 'incoming'
              ? 'No incoming requests yet'
              : 'You have not sent any requests yet'}
          </p>
          <p className="text-sm text-zinc-600 mt-1">
            {subTab === 'incoming'
              ? 'When verified students want to buy, borrow, or rent your gear, their requests appear here.'
              : 'Browse materials from your college or neighboring campuses to send a request.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {activeList.map((req) => {
            const isIncoming = subTab === 'incoming';
            const isExpanded = expandedId === req.id;
            const statusLabel = req.status.charAt(0).toUpperCase() + req.status.slice(1);
            const statusTone =
              req.status === 'accepted' || req.status === 'completed' || req.status === 'returned'
                ? 'text-emerald-800'
                : req.status === 'declined' || req.status === 'cancelled'
                  ? 'text-zinc-500'
                  : 'text-[#1D4ED8]';

            return (
              <article
                key={req.id}
                className="bg-white border border-zinc-200 rounded-xl p-5 sm:p-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <span>{formatTransactionLabel(req.transactionMode)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${statusTone}`}>Status: {statusLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{req.proposedTerms}</span>
                    </div>

                    <h2 className="text-lg font-semibold text-zinc-900">{req.listingTitle}</h2>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-700">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                      <span>
                        {isIncoming
                          ? `Requested by ${req.requesterName} (${req.requesterCollege})`
                          : `Owner: ${req.ownerName} (${req.ownerCollege})`}
                      </span>
                      {req.meetupSpot && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-zinc-500">Meetup: {req.meetupSpot}</span>
                        </>
                      )}
                    </div>

                    <p className="text-sm text-zinc-600 pt-1">{req.message}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isIncoming && req.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleOwnerDecision(req, 'accepted')}
                          className="px-3.5 py-2 bg-[#1D4ED8] text-white text-xs font-medium rounded-lg hover:bg-[#1E40AF] transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Accept</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleOwnerDecision(req, 'declined')}
                          className="px-3.5 py-2 bg-zinc-100 text-zinc-800 text-xs font-medium rounded-lg hover:bg-zinc-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Decline</span>
                        </button>
                      </>
                    )}

                    {isIncoming && req.status === 'accepted' && (
                      <>
                        {req.transactionMode !== 'sell' && (
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => handleOwnerDecision(req, 'returned')}
                            className="px-3.5 py-2 bg-emerald-700 text-white text-xs font-medium rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
                          >
                            Mark Returned
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleOwnerDecision(req, 'completed')}
                          className="px-3.5 py-2 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                        >
                          Mark Completed
                        </button>
                      </>
                    )}

                    {!isIncoming && req.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleCancelRequest(req)}
                        className="px-3.5 py-2 bg-zinc-100 text-zinc-800 text-xs font-medium rounded-lg hover:bg-zinc-200 transition-colors cursor-pointer"
                      >
                        Cancel Request
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : req.id)}
                      className="px-3.5 py-2 border border-zinc-200 text-zinc-700 text-xs font-medium rounded-lg hover:bg-zinc-50 transition-colors cursor-pointer"
                    >
                      {isExpanded ? 'Hide Messages' : 'Messages'}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <RequestChatThread request={req} user={user} profile={profile} />
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
