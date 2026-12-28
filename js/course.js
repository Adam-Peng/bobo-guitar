// Made by Tools/web_data.py from BoboGuitar/Core/Course.swift. Change the Swift file and run it again.
import { spot } from './music.js'

export const CHAPTERS = [
        { id: 1, title: ["认识吉他", "Hello, Guitar"], scene: "meadow", lessons: [
            { id: "hello", title: ["你好，吉他", "Meet your guitar"], icon: "hand.wave.fill", stages: [
                { kind: "talk", pages: [
                    { art: "parts", text: ["你好！我是拨拨，是一片会唱歌的拨片。这是你的新朋友，吉他！", "Hi! I'm Bobo, a singing guitar pick. And this is your new friend, the guitar!"] },
                    { art: "hold", text: ["坐直，把吉他的腰放在大腿上，琴头比琴身高一点点。", "Sit up tall. Rest the guitar's waist on your leg, with its head a little higher than its body."] },
                    { art: "strings", text: ["吉他有六根弦。最细的是一弦，最粗的是六弦。", "A guitar has six strings. The thinnest is string one, the thickest is string six."] }] },
                { kind: "tune" },
            ] },
            { id: "fingers", title: ["手指有号码", "Finger numbers"], icon: "hand.raised.fill", stages: [
                { kind: "talk", pages: [{ art: "fingers", text: ["按弦的手指有号码：食指一号，中指二号，无名指三号，小指四号。每个号码都有自己的颜色。", "The fingers that press have numbers: pointer is one, middle is two, ring is three, pinky is four. Each number has its own colour."] }] },
                { kind: "fingers" },
            ] },
            { id: "open1", title: ["拨响第一根弦", "Your first note"], icon: "1.circle.fill", stages: [
                { kind: "talk", pages: [{ art: "pluck", text: ["拿好拨片，从上往下轻轻拨。没有拨片，用大拇指也可以。", "Hold your pick and brush downwards, gently. No pick? Your thumb works too."] }] },
                { kind: "meet", spot: spot(1, 0) },
                { kind: "play", title: ["只弹一弦", "Just string one"], text: "E4 E4 E4:2 | E4 E4 E4:2" },
            ] },
            { id: "open3", title: ["三根弦的歌", "Three-string song"], icon: "3.circle.fill", stages: [
                { kind: "meet", spot: spot(2, 0) }, { kind: "meet", spot: spot(3, 0) },
                { kind: "play", title: ["换弦练习", "Changing strings"], text: "E4 E4 B3 B3 | G3 G3 B3 B3 | E4:4" },
                { kind: "song", song: "rain" },
            ] },
            { id: "frog", title: ["青蛙跳跳", "Frog Hop"], icon: "music.note", stages: [{ kind: "song", song: "frog" }, { kind: "balloons", notes: [64, 59, 55] }] },
        ] },
        { id: 2, title: ["手指来帮忙", "Fingers Join In"], scene: "brook", lessons: [
            { id: "press", title: ["学会按弦", "Pressing a string"], icon: "hand.point.up.left.fill", stages: [
                { kind: "talk", pages: [
                    { art: "press", text: ["手指竖起来，用指尖按在品丝的旁边，不是压在品丝上，声音就会亮亮的。", "Stand your finger up on its tip and press right beside the metal fret, not on top of it. Then the sound rings clear."] },
                    { art: "break_", text: ["指尖有一点点疼是正常的。疼了就休息，明天再来！", "Fingertips can feel a little sore at first. If they do, take a break and come back tomorrow!"] }] },
                { kind: "meet", spot: spot(2, 1) },
                { kind: "play", title: ["按一下，松一下", "Press and lift"], text: "B3 C4 B3 C4 | C4 C4 B3:2" },
            ] },
            { id: "noteD", title: ["三号手指 D", "Finger three: D"], icon: "3.square.fill", stages: [
                { kind: "meet", spot: spot(2, 3) }, { kind: "play", title: ["B C D 爬楼梯", "B C D stairs"], text: "B3 C4 D4:2 | D4 C4 B3:2 | C4 D4 C4 D4 | C4:4" },
            ] },
            { id: "buns", title: ["热十字包", "Hot Cross Buns"], icon: "music.note", stages: [{ kind: "play", title: ["热身", "Warm-up"], text: "E4 D4 C4:2 | E4 D4 C4:2" }, { kind: "song", song: "buns" }] },
            { id: "noteFG", title: ["一弦上的 F 和 G", "F and G"], icon: "g.square.fill", stages: [
                { kind: "meet", spot: spot(1, 1) }, { kind: "meet", spot: spot(1, 3) }, { kind: "play", title: ["E F G 爬楼梯", "E F G stairs"], text: "E4 F4 G4:2 | G4 F4 E4:2 | E4 G4 E4 G4 | F4:4" },
            ] },
            { id: "lamb", title: ["玛丽有只小羊羔", "Mary's Lamb"], icon: "music.note", stages: [{ kind: "song", song: "lamb" }, { kind: "echo", notes: [64, 62, 60, 67] }] },
            { id: "ode", title: ["欢乐颂", "Ode to Joy"], icon: "star.fill", stages: [{ kind: "play", title: ["热身", "Warm-up"], text: "E4 F4 G4 G4 | F4 E4 D4:2" }, { kind: "song", song: "ode" }] },
        ] },
        { id: 3, title: ["一根手指的和弦", "One-Finger Chords"], scene: "woods", lessons: [
            { id: "strum", title: ["扫三根弦", "Your first strum"], icon: "waveform", stages: [
                { kind: "talk", pages: [{ art: "strum", text: ["和弦就是几个音一起唱歌。从三弦轻轻扫到一弦！", "A chord is several notes singing together. Brush from string three down to string one!"] }] },
                { kind: "meetChord", chord: "miniEm" },
            ] },
            { id: "chordC", title: ["C 和弦", "The C chord"], icon: "c.square.fill", stages: [
                { kind: "meetChord", chord: "miniC" }, { kind: "play", title: ["Em 和 C", "Em and C"], text: "(miniEm):2 (miniEm):2 | (miniC):2 (miniC):2 | (miniEm):2 (miniC):2 | (miniC):4" }, { kind: "song", song: "boatC" },
            ] },
            { id: "chordG7", title: ["G7 和弦", "The G7 chord"], icon: "g.square.fill", stages: [
                { kind: "meetChord", chord: "miniG7" }, { kind: "play", title: ["C 和 G7", "C and G7"], text: "(miniC):2 (miniC):2 | (miniG7):2 (miniG7):2 | (miniC):2 (miniG7):2 | (miniC):4" }, { kind: "song", song: "lambC" },
            ] },
            { id: "bee", title: ["小蜜蜂", "Lightly Row"], icon: "music.note", stages: [{ kind: "song", song: "bee" }] },
            { id: "bells", title: ["铃儿响叮当", "Jingle Bells"], icon: "star.fill", stages: [{ kind: "song", song: "bells" }] },
        ] },
        { id: 4, title: ["三弦的歌", "String-Three Songs"], scene: "seaside", lessons: [
            { id: "noteA", title: ["二号手指 A", "Finger two: A"], icon: "2.square.fill", stages: [
                { kind: "meet", spot: spot(3, 2) }, { kind: "play", title: ["G A B 爬楼梯", "G A B stairs"], text: "G3 A3 B3:2 | B3 A3 G3:2 | G3 B3 A3 G3 | G3:4" },
            ] },
            { id: "star", title: ["小星星", "Twinkle, Twinkle"], icon: "music.note", stages: [{ kind: "song", song: "star" }, { kind: "balloons", notes: [55, 57, 59, 60, 62, 64] }] },
            { id: "bridge", title: ["伦敦桥", "London Bridge"], icon: "music.note", stages: [{ kind: "song", song: "bridge" }] },
            { id: "boat", title: ["划小船", "Row Your Boat"], icon: "music.note", stages: [{ kind: "song", song: "boat" }, { kind: "echo", notes: [55, 57, 59, 62] }] },
            { id: "cake", title: ["生日快乐", "Happy Birthday"], icon: "star.fill", stages: [{ kind: "play", title: ["热身", "Warm-up"], text: "G3 A3 G3 C4 | B3:4 | G3 A3 G3 D4 | C4:4" }, { kind: "song", song: "cake" }] },
        ] },
        { id: 5, title: ["四弦的朋友", "String-Four Friends"], scene: "desert", lessons: [
            { id: "noteDE", title: ["D、E 和 F", "D, E and F"], icon: "4.circle.fill", stages: [
                { kind: "meet", spot: spot(4, 0) }, { kind: "meet", spot: spot(4, 2) }, { kind: "meet", spot: spot(4, 3) }, { kind: "play", title: ["D E F G 爬楼梯", "D E F G stairs"], text: "D3 E3 F3 G3 | G3 F3 E3 D3 | D3 F3 E3 G3 | D3:4" },
            ] },
            { id: "tiger", title: ["两只老虎", "Frère Jacques"], icon: "music.note", stages: [{ kind: "song", song: "tiger" }] },
            { id: "barn", title: ["王老先生有块地", "Old MacDonald"], icon: "music.note", stages: [{ kind: "song", song: "barn" }, { kind: "balloons", notes: [50, 52, 55, 57, 59] }] },
            { id: "jasmine", title: ["茉莉花", "Jasmine Flower"], icon: "star.fill", stages: [{ kind: "play", title: ["热身", "Warm-up"], text: "B3 D4 E4 G4 | E4 D4 B3 A3 | G3 E3 D3:2" }, { kind: "song", song: "jasmine" }] },
        ] },
        { id: 6, title: ["低音怪兽", "Low-Note Monsters"], scene: "night", lessons: [
            { id: "low5", title: ["五弦 A B C", "String five"], icon: "5.circle.fill", stages: [
                { kind: "meet", spot: spot(5, 0) }, { kind: "meet", spot: spot(5, 2) }, { kind: "meet", spot: spot(5, 3) }, { kind: "play", title: ["A B C 爬楼梯", "A B C stairs"], text: "A2 B2 C3:2 | C3 B2 A2:2 | A2 C3 B2 A2 | A2:4" },
            ] },
            { id: "low6", title: ["六弦 E F G", "String six"], icon: "6.circle.fill", stages: [
                { kind: "meet", spot: spot(6, 0) }, { kind: "meet", spot: spot(6, 1) }, { kind: "meet", spot: spot(6, 3) }, { kind: "play", title: ["怪兽爬楼梯", "Monster stairs"], text: "E2 F2 G2:2 | G2 F2 E2:2 | E2 G2 F2 E2 | E2:4" },
            ] },
            { id: "elephant", title: ["大象散步", "Elephant Walk"], icon: "music.note", stages: [{ kind: "song", song: "elephant" }] },
            { id: "train", title: ["蓝调小火车", "Little Blues Train"], icon: "music.note", stages: [{ kind: "song", song: "train" }, { kind: "echo", notes: [40, 43, 45, 47] }] },
            { id: "elise", title: ["献给爱丽丝", "Für Elise"], icon: "star.fill", stages: [{ kind: "play", title: ["四号手指热身", "Pinky warm-up"], text: "E4 D#4 E4 D#4 | E4 B3 D4 C4 | A3:4" }, { kind: "song", song: "elise" }] },
        ] },
        { id: 7, title: ["大和弦", "Big Chords"], scene: "peak", lessons: [
            { id: "bigEm", title: ["六根弦的 Em", "Six-string Em"], icon: "e.square.fill", stages: [
                { kind: "talk", pages: [{ art: "chord", chord: "em", text: ["二号和三号手指并排按好，然后六根弦一起扫！", "Put fingers two and three side by side, then brush all six strings!"] }] },
                { kind: "meetChord", chord: "em" }, { kind: "play", title: ["Em 节奏", "Em rhythm"], text: "(em) (em) (em):2 | (em) (em) (em):2 | (em):4" },
            ] },
            { id: "bigD", title: ["D 和弦", "The D chord"], icon: "d.square.fill", stages: [
                { kind: "meetChord", chord: "d" }, { kind: "play", title: ["Em 和 D", "Em and D"], text: "(em):2 (em):2 | (d):2 (d):2 | (em):2 (d):2 | (em):4" }, { kind: "song", song: "sailor" },
            ] },
            { id: "bigAmC", title: ["Am 和 C", "Am and C"], icon: "a.square.fill", stages: [
                { kind: "meetChord", chord: "am" }, { kind: "meetChord", chord: "c" }, { kind: "play", title: ["Am 和 C", "Am and C"], text: "(am):2 (am):2 | (c):2 (c):2 | (am):2 (c):2 | (am):4" },
            ] },
            { id: "bigG", title: ["G 和弦", "The G chord"], icon: "g.square.fill", stages: [
                { kind: "meetChord", chord: "g" }, { kind: "play", title: ["G、C、D 换一换", "G, C and D"], text: "(g):4 | (c):4 | (d):4 | (g):4" }, { kind: "song", song: "starC" },
            ] },
            { id: "sleeves", title: ["绿袖子", "Greensleeves"], icon: "star.fill", stages: [{ kind: "song", song: "sleeves" }] },
        ] },
]

export const LESSONS = CHAPTERS.flatMap(c => c.lessons)
export const chapterOf = l => CHAPTERS.find(c => c.lessons.includes(l))
