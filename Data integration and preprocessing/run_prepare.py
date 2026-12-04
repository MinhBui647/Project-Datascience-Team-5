"""Run the whole data preparation with one command.

Usage:  python "Data integration and preprocessing/run_prepare.py"              (pull new crawler data from HF, then prepare)
        python "Data integration and preprocessing/run_prepare.py" --offline    (only data already in raw_data)
        python "Data integration and preprocessing/run_prepare.py" --rebuild    (recreate matches.csv from scratch)
        python "Data integration and preprocessing/run_prepare.py" --from-api   (fallback: call the source APIs directly)
        add --now <ISO time> to fix "now" (needed with --offline on old raw data, else played matches look upcoming)

Steps: update_current_season (pull raw data, stages 1-3, matches.csv) -> features -> players (player_matches.csv)
       -> validate -> data_dictionary
       -> contract (feature_spec.csv, source_freshness.json, manifest outputs for EDA readiness / training)
       -> readiness_feedback (issues EDA last reported for TV2, open data requests; information only).
Exit code 1 when the quality checks or the data contract fail.
"""
import sys

import contract
import data_dictionary
import features
import players
import readiness_feedback
import update_current_season
import validate


def main():
    update_current_season.main()   # reads --offline / --rebuild / --from-api / --now from the command line
    print("\n== Stage 5: features")
    features.main()
    ok_players = players.main()    # stage 5b: player_matches.csv (module 4b), with its own checks
    print("\n== Stage 6: quality checks")
    ok = validate.main() and ok_players
    data_dictionary.main()
    ok = contract.main() and ok    # stage 7: feature_spec, source_freshness, manifest outputs
    readiness_feedback.main()      # stage 8: what EDA readiness last reported for TV2 (never fails)
    return ok


if __name__ == "__main__":
    sys.exit(0 if main() else 1)
