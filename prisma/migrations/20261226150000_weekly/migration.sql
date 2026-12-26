-- Seasons last a week, and each has one map: its challenge ('weekly', id s<season>-<rules version>), whose board is the
-- season's. It takes over from the daily map; the old dailies stay as they are, with their runs.
alter table challenges drop constraint challenges_kind_check;
alter table challenges add constraint challenges_kind_check check ((kind = 'daily') = (day is not null) and kind in ('daily', 'weekly', 'duel'));
