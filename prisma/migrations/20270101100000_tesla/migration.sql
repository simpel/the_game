-- The Tesla replaces the Pulse, so the Pulse's numbers are no longer ones a set can hold: a set that still had any
-- would be refused whole (core/balance.ts). The Tesla starts from its own defaults.
update tunes set balance = balance #- '{towers,pulse}' where balance #> '{towers,pulse}' is not null;
update balance_next set balance = balance #- '{towers,pulse}' where balance #> '{towers,pulse}' is not null;
