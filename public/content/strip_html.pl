#!/usr/bin/perl
use strict;
use warnings;
use File::Spec;
use FindBin qw($Bin);
use JSON::PP ();

# Overall Usage: perl strip_html.pl [--dry-run] [sessions_dir]
# to change the name of your sessions directory, go to line 21 and change 
# it from sessions to whatever your json exercises directory is.

# --dry-run anywhere on the command line turns on report-only mode
# (grep in scalar context returns the match count, 1 or more is true, 0 is false.
my $dry_run = grep { $_ eq '--dry-run' } @ARGV;

# Everything that isn't the --dry-run flag is assigned to an array of args.
my @args    = grep { $_ ne '--dry-run' } @ARGV;

# Optional first positional argument overrides the target directory; otherwise
# default to the "sessions" folder next to this script ($Bin), regardless of
# the current working directory.
my $dir = $args[0] // File::Spec->catdir($Bin, 'exercises');

strip_html_from_session_files($dir, $dry_run);

# Removes every HTML tag/comment from the string values of each *.json file in $dir.
# Only the contents of JSON string literals are modified, so the original
# formatting, key order and encoding of the files are preserved.
sub strip_html_from_session_files {
    my ($dir, $dry_run) = @_;
    die "Directory not found: $dir\n" unless -d $dir;

    opendir(my $dh, $dir) or die "Cannot open $dir: $!\n";
    my @files = sort grep { /\.json\z/i && -f File::Spec->catfile($dir, $_) } readdir $dh;
    closedir $dh;

    my ($changed_files, $total_removed) = (0, 0);
    for my $name (@files) {
        my $path = File::Spec->catfile($dir, $name);

        open(my $in, '<:raw', $path) or die "Cannot read $path: $!\n";
        my $text = do { local $/; <$in> };
        close $in;

        my $removed = 0;
        $text =~ s{"((?:[^"\\]|\\.)*)"}{
            my $str = $1;
            $removed += _strip_tags(\$str);
            qq{"$str"};
        }gse;

        next unless $removed;

        # Make sure the result is still valid JSON before touching the file.
        eval { JSON::PP->new->decode($text); 1 }
            or die "Result for $path is not valid JSON, file left unchanged: $@";

        printf "%-20s %4d tag(s) removed\n", $name, $removed;
        $changed_files++;
        $total_removed += $removed;
        next if $dry_run;

        my $tmp = "$path.tmp";
        open(my $out, '>:raw', $tmp) or die "Cannot write $tmp: $!\n";
        print {$out} $text;
        close $out or die "Cannot close $tmp: $!\n";
        rename($tmp, $path) or die "Cannot replace $path: $!\n";
    }

    printf "%s%d tag(s) removed from %d of %d file(s).\n",
        ($dry_run ? '[dry run] ' : ''), $total_removed, $changed_files, scalar @files;
    return $total_removed;
}

# Strips HTML tags from a raw (still JSON-escaped) string, editing it in place.
# Takes a reference to the string and returns the number of tags removed.
sub _strip_tags {
    my ($ref) = @_;

    # JSON may write "<" and ">" literally or as the escapes \u003c / \u003e,
    # so both forms are accepted as tag delimiters (hex digit in either case).
    my $lt = qr/(?:<|\\u003[cC])/;
    my $gt = qr/(?:>|\\u003[eE])/;

    # s///g returns the number of replacements made, which is added to $n.
    my $n = 0;

    # HTML comments: "<!--" up to the nearest "-->". The non-greedy .*? stops
    # at the first closing marker, and /s lets a comment span multiple lines.
    $n += $$ref =~ s{$lt!--.*?--$gt}{}gs;

    # Opening, closing and self-closing tags, e.g. <u>, </b>, <br/>,
    # <span style="color:red">. Breakdown:
    #   $lt /?                        "<", optionally followed by "/" (closing tag)
    #   [A-Za-z][A-Za-z0-9:-]*        tag name; must start with a letter, so text
    #                                 such as "1 < 2" is never treated as a tag
    #   (?:\s(?:(?!$gt).)*?)?         optional attributes: whitespace, then any
    #                                 characters up to (not including) the next ">"
    #   /? $gt                        optional "/" for self-closing tags, then ">"
    # Tags are deleted outright; no space is inserted in their place.
    $n += $$ref =~ s{$lt/?[A-Za-z][A-Za-z0-9:-]*(?:\s(?:(?!$gt).)*?)?/?$gt}{}gs;

    return $n;
}
