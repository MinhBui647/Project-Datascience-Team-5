import sys

import data_dictionary
import features
import update_current_season
import validate


def main():
    update_current_season.main()   # reads --offline / --rebuild / --from-api / --now from the command line
    print("\n== Stage 5: features")
    features.main()
    print("\n== Stage 6: quality checks")
    ok = validate.main()
    data_dictionary.main()
    return ok


if __name__ == "__main__":
    sys.exit(0 if main() else 1)
