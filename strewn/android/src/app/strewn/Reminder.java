package app.strewn;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;

/** Says when a finished week, month or year is ready to post. Off until the person turns it on; checks a few times a day. */
public final class Reminder extends JobService {
    private static final int JOB = 1; private static final String CHANNEL = "ready";
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("reminders", MODE_PRIVATE); }
    static boolean allowed(Context c) { return (Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) && c.getSystemService(NotificationManager.class).areNotificationsEnabled(); }
    static boolean on(Context c) { return prefs(c).getBoolean("on", false) && allowed(c); }
    static void set(Context c, boolean on) {
        prefs(c).edit().putBoolean("on", on).apply(); JobScheduler s = c.getSystemService(JobScheduler.class);
        if (on) s.schedule(new JobInfo.Builder(JOB, new ComponentName(c, Reminder.class)).setPeriodic(3 * 3_600_000L).setPersisted(true).build()); else s.cancel(JOB);
    }

    @Override public boolean onStartJob(JobParameters job) { new Thread(() -> { try { check(); } catch (RuntimeException | JSONException e) { /* tries again in a few hours */ } jobFinished(job, false); }).start(); return true; }
    @Override public boolean onStopJob(JobParameters job) { return false; }

    private void check() throws JSONException {
        int hour = LocalTime.now().getHour(); if (hour < 10 || hour > 20 || !on(this)) return;
        LocalDate d = LocalDate.now(); String about, title, text; LocalDate from, to;
        // The year comes first, then the month, then the week, so there is never more than one message on a day.
        if (d.getMonthValue() == 12 && d.getDayOfMonth() >= 15 || d.getMonthValue() == 1 && d.getDayOfMonth() <= 3) { int y = d.getMonthValue() == 12 ? d.getYear() : d.getYear() - 1; about = "year"; from = LocalDate.of(y, 1, 1); to = from.plusYears(1); title = "Your " + y + " rewind is ready to make"; text = "The best of the year in one video."; }
        else if (d.getDayOfMonth() <= 3) { from = d.withDayOfMonth(1).minusMonths(1); to = from.plusMonths(1); about = "month"; title = "Your " + from.getMonth().getDisplayName(TextStyle.FULL, Locale.ENGLISH) + " rewind is ready to make"; text = "See the month as a video."; }
        else if (d.getDayOfWeek() == DayOfWeek.SUNDAY && hour >= 17 || d.getDayOfWeek() == DayOfWeek.MONDAY) { boolean monday = d.getDayOfWeek() == DayOfWeek.MONDAY; from = monday ? d.minusDays(7) : d.minusDays(6); to = from.plusDays(7); about = "week"; title = "Your week is ready to post"; text = "Turn it into a carousel."; }
        else return;
        String key = about + from; if (key.equals(prefs(this).getString("last", ""))) return;
        ZoneId z = ZoneId.systemDefault(); int n = new JSONArray(new Library(this).list(from.atStartOfDay(z).toInstant().toEpochMilli(), to.atStartOfDay(z).toInstant().toEpochMilli())).length(); if (n < 6) return;
        NotificationManager m = getSystemService(NotificationManager.class); m.createNotificationChannel(new NotificationChannel(CHANNEL, "Ready to post", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(this, about.hashCode(), new Intent(this, MainActivity.class).putExtra("about", about), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        m.notify(1, new Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.mark_plain).setColor(0xFFFF9EC4).setContentTitle(title).setContentText(n + " photos and videos. " + text).setContentIntent(open).setAutoCancel(true).build()); prefs(this).edit().putString("last", key).apply();
    }
}
