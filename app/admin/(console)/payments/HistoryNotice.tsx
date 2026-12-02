import { Alert } from "@/app/site/icons";

/**
 * TEMPORARY: PayFast is refusing the shop's requests for its transaction history, so this page can't list payments. It goes by itself, for good, once the daily check
 * first reads the history again (`historyNoticeOpen` in `lib/admin/payments.ts`, which says what to delete after).
 */
export function HistoryNotice() {
  return (
    <p className="pay__status" role="status">
      <Alert size={18} />
      <span>
        This is an issue on PayFast’s side: it is refusing the shop’s requests for its transaction history, so the payments below can’t be shown here for now. It doesn’t affect payments themselves. Customers can still pay and orders are still marked paid. Only
        viewing the history in this console is affected, and you can still see every transaction in your PayFast dashboard. This notice goes away by itself once the daily check can read PayFast’s history again.
      </span>
    </p>
  );
}
