set -eu
g++ -std=c++17 -Ofast -fopenmp -fPIC -shared -march=native field.cpp -o field.so
