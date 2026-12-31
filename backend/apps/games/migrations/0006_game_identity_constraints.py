# Added after 0005 has filled in every fingerprint and brought every date and ECO code to its standard form,
# so existing rows already satisfy them (docs/database/SCHEMA.md §9).

from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('games', '0005_normalise_and_fingerprint_games'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddConstraint(
            model_name='game',
            constraint=models.UniqueConstraint(fields=('owner', 'fingerprint'), name='uniq_game_owner_fingerprint'),
        ),
        migrations.AddConstraint(
            model_name='game',
            constraint=models.CheckConstraint(condition=models.Q(('eco', ''), ('eco__regex', '^[A-E][0-9]{2}$'), _connector='OR'), name='game_eco_valid'),
        ),
        migrations.AddConstraint(
            model_name='game',
            constraint=models.CheckConstraint(condition=models.Q(('date', ''), ('date__regex', '^[0-9]{4}\\.([0-9]{2}|\\?\\?)\\.([0-9]{2}|\\?\\?)$'), _connector='OR'), name='game_date_valid'),
        ),
    ]
