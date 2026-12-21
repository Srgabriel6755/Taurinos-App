package br.com.taurinos.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class TaurinosWidgetProvider extends AppWidgetProvider {

    public static void updateAppWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String piquete = prefs.getString("taurinos_widget_piquete", "Piquete Ativo • Ciclo Rotacionado");
        String brincos = prefs.getString("taurinos_widget_brincos", "📡 Brincos Inteligentes Ativos");
        String gmd = prefs.getString("taurinos_widget_gmd", "⚖️ Aguardando nova pesagem para GMD");
        String hora = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date());

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_taurinos);
        views.setTextViewText(R.id.widget_titulo, "🐂 Taurinos • Atualizado " + hora);
        views.setTextViewText(R.id.widget_piquete, piquete);
        views.setTextViewText(R.id.widget_brincos, brincos);
        views.setTextViewText(R.id.widget_gmd, gmd);

        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, pendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }
}
