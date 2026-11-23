package com.copagostar.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.DecimalFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class CopaWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_REFRESH = "com.copagostar.widget.ACTION_REFRESH";
    private static final String API_URL = "https://copadash.amadehlaziz.com/api/mobile/widget-pulse";
    private static final String DASHBOARD_URL = "https://copadash.amadehlaziz.com/#overview";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        // The broadcast from updatePeriodMillis delivers both APPWIDGET_UPDATE and ACTION_REFRESH in onReceive;
        // one fetch for the whole provider instance is enough.
        fetchDataAndUpdate(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (ACTION_REFRESH.equals(intent.getAction())) {
            // goAsync keeps the process alive while the network call runs: a plain thread started from a
            // broadcast may be killed by the system before it finishes, which shows as "no connection".
            final PendingResult pending = goAsync();
            new Thread(() -> {
                try {
                    fetchDataAndUpdateBlocking(context);
                } finally {
                    pending.finish();
                }
            }).start();
        }
    }

    static void refreshAll(Context context) {
        Intent refresh = new Intent(context, CopaWidgetProvider.class);
        refresh.setAction(ACTION_REFRESH);
        try {
            context.sendBroadcast(refresh);
        } catch (Exception ignored) {}
    }

    private static void bindIntents(Context context, RemoteViews views) {
        Intent refreshIntent = new Intent(context, CopaWidgetProvider.class);
        refreshIntent.setAction(ACTION_REFRESH);
        PendingIntent refreshPendingIntent = PendingIntent.getBroadcast(
                context, 0, refreshIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.btn_refresh, refreshPendingIntent);

        Intent openIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(DASHBOARD_URL));
        PendingIntent openPendingIntent = PendingIntent.getActivity(
                context, 1, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_container, openPendingIntent);
    }

    private static void fetchDataAndUpdate(Context context) {
        new Thread(() -> fetchDataAndUpdateBlocking(context)).start();
    }

    private static void fetchDataAndUpdateBlocking(Context context) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(API_URL);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(15000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("Accept", "application/json");
            // Widget credential issued by the dashboard; without it the API returns 401.
            String token = context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE)
                    .getString(MainActivity.TOKEN, "");
            if (token != null && !token.isEmpty()) {
                conn.setRequestProperty("Authorization", "Bearer " + token);
            }

            int code = conn.getResponseCode();
            StringBuilder response = new StringBuilder();
            if (code == 200) {
                BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
                String line;
                while ((line = reader.readLine()) != null) {
                    response.append(line);
                }
                reader.close();
                parseAndUpdateViews(context, response.toString());
            } else if (code == 401) {
                showError(context, "توکن ویجت ثبت یا تمدید نشده");
            } else {
                showError(context, "خطای سرور " + code);
            }
        } catch (Exception e) {
            // Surface the real reason instead of a generic message, so a failed connection is diagnosable.
            showError(context, "عدم اتصال: " + e.getClass().getSimpleName());
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static void parseAndUpdateViews(Context context, String jsonStr) {
        try {
            JSONObject json = new JSONObject(jsonStr);
            String timeNow = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date());

            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_layout);

            if (json.has("available") && !json.optBoolean("available")) {
                views.setTextViewText(R.id.txt_title, "نبض فروش");
                views.setTextViewText(R.id.txt_amount, json.optString("reason", "داده موجود نیست"));
                views.setTextViewText(R.id.txt_chips, "—");
                views.setTextViewText(R.id.txt_date, toFaDigits(timeNow));
                bindPodium(views, null);
                bindIntents(context, views);
                push(context, views);
                return;
            }

            double actualRial = json.optDouble("actual_rial", json.optDouble("net_rial_vat", 0));
            long actualToman = Math.round(actualRial / 10.0);
            double targetPct = json.optDouble("target_achievement_pct", Double.NaN);
            int activeCust = json.optInt("active_customers_count", 0);
            int workingDays = json.optInt("working_days", 0);
            int elapsedDays = json.optInt("elapsed_working_days", 0);
            String asOfDate = json.optString("as_of_date", "");

            String dateText = toFaDigits(asOfDate) + (asOfDate.isEmpty() ? "" : " ، ") + toFaDigits(timeNow);
            String amountText = toFaCurrency(actualToman) + " تومان";

            views.setTextViewText(R.id.txt_date, dateText);
            views.setTextViewText(R.id.txt_title, "فروش محقق‌شده");
            views.setTextViewText(R.id.txt_amount, amountText);

            String trendText;
            if (!Double.isNaN(targetPct)) {
                double diff = targetPct - 100.0;
                trendText = (diff < 0 ? "↓ " : "↑ ") + toFaDigits(String.format(Locale.US, "%.0f", Math.abs(diff))) + "٪" + (diff < 0 ? "-" : "+");
            } else {
                trendText = "—";
            }

            String chips = "تحقق: " + (Double.isNaN(targetPct) ? "—" : toFaDigits(String.format(Locale.US, "%.0f", targetPct)) + "٪")
                    + "  ·  " + toFaCurrency(activeCust) + " خریدار"
                    + (workingDays > 0 ? "  ·  " + toFaDigits(String.valueOf(elapsedDays)) + " از " + toFaDigits(String.valueOf(workingDays)) + " روز" : "");
            views.setTextViewText(R.id.txt_chips, chips);

            bindPodium(views, json.optJSONArray("top_branches"));

            bindIntents(context, views);
            push(context, views);
        } catch (Exception ignored) {
            showError(context, "پاسخ نامعتبر از سرور");
        }
    }

    /** Renders up to three branches as "1 شهر — ۹۸٪ · ۱۲ میلیارد" lines, blanking unused rows. */
    private static void bindPodium(RemoteViews views, JSONArray branches) {
        int[] rows = {R.id.txt_branch_1, R.id.txt_branch_2, R.id.txt_branch_3};
        for (int i = 0; i < rows.length; i++) {
            String text = "—";
            if (branches != null && i < branches.length()) {
                JSONObject b = branches.optJSONObject(i);
                if (b != null) {
                    String name = b.optString("name", "");
                    double pct = b.optDouble("achieved_pct", Double.NaN);
                    double rial = b.optDouble("actual_rial", 0);
                    String amount = toFaDigits(String.valueOf(Math.round(rial / 1e9))) + " میلیارد";
                    text = toFaDigits(String.valueOf(i + 1)) + ". " + name
                            + (Double.isNaN(pct) ? "" : " — " + toFaDigits(String.format(Locale.US, "%.0f", pct)) + "٪")
                            + " · " + amount;
                }
            }
            views.setTextViewText(rows[i], text);
        }
    }

    /** Error state: the widget shows what went wrong instead of stale made-up numbers. */
    private static void showError(Context context, String message) {
        try {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_layout);
            String timeNow = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date());
            views.setTextViewText(R.id.txt_date, toFaDigits(timeNow));
            views.setTextViewText(R.id.txt_title, "نبض فروش");
            views.setTextViewText(R.id.txt_amount, message);
            views.setTextViewText(R.id.txt_chips, "برای اصلاح، برنامه Copa را باز کنید");
            bindPodium(views, null);
            bindIntents(context, views);
            push(context, views);
        } catch (Exception ignored) {}
    }

    private static void push(Context context, RemoteViews views) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName thisWidget = new ComponentName(context, CopaWidgetProvider.class);
        manager.updateAppWidget(thisWidget, views);
    }

    public static String toFaDigits(String input) {
        if (input == null) return "";
        char[] fa = {'۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'};
        StringBuilder sb = new StringBuilder();
        for (char c : input.toCharArray()) {
            if (c >= '0' && c <= '9') {
                sb.append(fa[c - '0']);
            } else {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    public static String toFaCurrency(long number) {
        DecimalFormat df = new DecimalFormat("#,###");
        return toFaDigits(df.format(number));
    }
}