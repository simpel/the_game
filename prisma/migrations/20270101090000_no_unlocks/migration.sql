-- Every tower is open from the start of a run, so its unlock price is no longer a number a set can hold: a set that
-- still had one would be refused whole (core/balance.ts).
update tunes set balance = balance #- '{towers,frost,unlock}' #- '{towers,long,unlock}' #- '{towers,pulse,unlock}' #- '{towers,healer,unlock}'
where jsonb_path_exists(balance, '$.towers.*.unlock');
update balance_next set balance = balance #- '{towers,frost,unlock}' #- '{towers,long,unlock}' #- '{towers,pulse,unlock}' #- '{towers,healer,unlock}'
where jsonb_path_exists(balance, '$.towers.*.unlock');
